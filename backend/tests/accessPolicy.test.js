"use strict";
process.env.MONGODB_URI = process.env.MONGODB_URI || "mongodb://localhost/x";
process.env.JWT_SECRET = process.env.JWT_SECRET || "x".repeat(32);
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || "y".repeat(32);
const test = require("node:test");
const assert = require("node:assert");
const P = require("../utils/accessPolicy");

const A = "a".repeat(24);
const B = "b".repeat(24);
const NOW = new Date("2026-06-15T10:00:00Z");

test("endpointFor names every route", () => {
  assert.equal(P.endpointFor("/classes"), "classes");
  assert.equal(P.endpointFor(`/classes/${A}/attendance`), "class-attendance");
  assert.equal(P.endpointFor("/students/S1/attendance"), "student-attendance");
  assert.equal(P.endpointFor("/nope"), null);
});

test("a key without scopes keeps reading attendance data only (older keys never gain exam data)", () => {
  for (const id of P.LEGACY_IDS) assert.ok(P.checkRequest({}, id, { query: {} }).ok, id);
  for (const id of P.ENDPOINT_IDS.filter((x) => !P.LEGACY_IDS.includes(x))) {
    assert.equal(P.checkRequest({}, id, { query: {} }).statusCode, 403, id);
  }
});

test("exam data: class-limited keys must name an allowed class; schedules are trimmed", () => {
  const policy = { scopes: P.ENDPOINT_IDS, allowedClassIds: [A] };
  for (const id of ["exam-summary", "exam-marks", "exam-toppers"]) {
    assert.equal(P.checkRequest(policy, id, { query: {} }).statusCode, 400, id);
    assert.equal(P.checkRequest(policy, id, { query: { classId: B } }).statusCode, 403, id);
    assert.ok(P.checkRequest(policy, id, { query: { classId: A } }).ok, id);
  }
  const sch = { schedule: [{ classId: A }, { classId: B }] };
  assert.equal(P.shapeResponse(policy, "exam-schedule", sch).data.schedule.length, 1);
  const stu = (id) => ({ student: { scholarNumber: "1", class: { classId: id } } });
  assert.ok(P.shapeResponse(policy, "student-exam-marks", stu(B)).deny);
  assert.equal(P.endpointFor("/exams/toppers"), "exam-toppers");
  assert.equal(P.endpointFor(`/exams/${A}/marks`), "exam-marks");
  assert.equal(P.endpointFor("/students/S1/exam-marks"), "student-exam-marks");
});

test("scopes limit which endpoints a key can read", () => {
  const policy = { scopes: ["classes", "status"] };
  assert.ok(P.checkRequest(policy, "classes", {}).ok);
  assert.equal(P.checkRequest(policy, "attendance", {}).statusCode, 403);
});

test("class limit: school-wide summaries off, other classes refused, classId required for records", () => {
  const policy = { allowedClassIds: [A] };
  assert.equal(P.checkRequest(policy, "overview", {}).statusCode, 403);
  assert.equal(P.checkRequest(policy, "monthly-summary", {}).statusCode, 403);
  assert.ok(P.checkRequest(policy, "class-attendance", { params: { classId: A } }).ok);
  assert.equal(P.checkRequest(policy, "class-attendance", { params: { classId: B } }).statusCode, 403);
  assert.equal(P.checkRequest(policy, "attendance", { query: {} }).statusCode, 400);
  assert.equal(P.checkRequest(policy, "attendance", { query: { classId: B } }).statusCode, 403);
  assert.ok(P.checkRequest(policy, "attendance", { query: { classId: A } }).ok);
});

test("class list and student answers are trimmed to allowed classes", () => {
  const policy = { allowedClassIds: [A] };
  const classes = { classes: [{ _id: A }, { _id: B }] };
  assert.equal(P.shapeResponse(policy, "classes", classes).data.classes.length, 1);
  const stu = (id) => ({ student: { scholarNumber: "1", class: { classId: id } } });
  assert.ok(P.shapeResponse(policy, "student-attendance", stu(A)).data);
  assert.ok(P.shapeResponse(policy, "student-attendance", stu(B)).deny);
});

test("hide personal details removes student and parent names but keeps class names and counts", () => {
  const out = P.stripPersonal({
    records: [{ student: { scholarNumber: "7", name: "Asha", fatherName: "Ram", gender: "F" }, class: { name: "Class 5" } }],
    summary: { present: 3 },
  });
  const r = out.records[0];
  assert.equal(r.student.name, undefined);
  assert.equal(r.student.fatherName, undefined);
  assert.equal(r.student.scholarNumber, "7");
  assert.equal(r.class.name, "Class 5");
  assert.equal(out.summary.present, 3);
  assert.equal(P.checkRequest({ hidePersonalDetails: true }, "attendance", { query: { search: "asha" } }).statusCode, 400);
});

test("past-days window refuses older dates and fills in a start date when none is given", () => {
  const policy = { maxPastDays: 30 };
  assert.equal(P.checkRequest(policy, "attendance", { query: { from: "2026-01-01" } }, NOW).statusCode, 403);
  assert.equal(P.checkRequest(policy, "overview", { query: { date: "2026-05-01" } }, NOW).statusCode, 403);
  assert.equal(P.checkRequest(policy, "monthly-summary", { query: { year: "2026", month: "2" } }, NOW).statusCode, 403);
  assert.ok(P.checkRequest(policy, "overview", { query: { date: "2026-06-10" } }, NOW).ok);
  const q = {};
  assert.ok(P.checkRequest(policy, "attendance", { query: q }, NOW).ok);
  assert.equal(q.from, "2026-05-16");
});

test("per-key limiter allows up to the limit per minute", () => {
  const l = P.createLimiter();
  assert.ok(l.take("k", 2, 1000));
  assert.ok(l.take("k", 2, 1001));
  assert.equal(l.take("k", 2, 1002), false);
  assert.ok(l.take("k", 2, 62000));
  assert.ok(l.take("k", null, 1002));
});

test("sanitizePolicy drops junk and rejects bad numbers", () => {
  const ok = P.sanitizePolicy({ scopes: ["classes", "evil"], allowedClassIds: [A, { $ne: 1 }, "zz"], hidePersonalDetails: "yes", maxPastDays: "", rateLimitPerMinute: 60 });
  assert.deepEqual(ok.policy.scopes, ["classes"]);
  assert.deepEqual(ok.policy.allowedClassIds, [A]);
  assert.equal(ok.policy.hidePersonalDetails, false);
  assert.equal(ok.policy.maxPastDays, null);
  assert.equal(ok.policy.rateLimitPerMinute, 60);
  assert.ok(P.sanitizePolicy({ maxPastDays: -3 }).error);
  assert.ok(P.sanitizePolicy({ rateLimitPerMinute: "abc" }).error);
});

test("csv cells cannot run as spreadsheet formulas", () => {
  const { csvCell, outcomeFor } = require("../services/accessLog.service");
  assert.equal(csvCell('=HYPERLINK("x")'), `"'=HYPERLINK(""x"")"`);
  assert.equal(csvCell("plain"), '"plain"');
  assert.equal(outcomeFor(200), "ok");
  assert.equal(outcomeFor(429), "blocked");
  assert.equal(outcomeFor(500), "failed");
});
