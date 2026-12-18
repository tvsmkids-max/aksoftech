"use strict";
require("./helpers");
process.env.MONGODB_URI ||= "mongodb://placeholder/none";
process.env.JWT_SECRET ||= "x";
process.env.JWT_REFRESH_SECRET ||= "y";
const test = require("node:test");
const assert = require("node:assert/strict");
const { _internals } = require("../services/studentProfile.service");

test("overall result: 33% or more is PASS whatever the subjects, below is FAIL, absent is incomplete", () => {
  assert.equal(_internals.overall([{ result: "pass" }, { result: "pass" }], 80), "PASS");
  assert.equal(_internals.overall([{ result: "pass" }, { result: "fail" }], 45), "PASS"); // a failed subject does not decide
  assert.equal(_internals.overall([{ result: "pass" }, { result: "pass" }], 32.99), "FAIL");
  assert.equal(_internals.overall([{ result: "fail" }, { result: "pass" }], 33), "PASS");
  assert.equal(_internals.overall([{ result: "fail" }, { result: "absent" }], 60), "INCOMPLETE");
  assert.equal(_internals.overall([{ result: "pass" }, { result: "absent", gradeOnly: true }], 50), "PASS");
  assert.equal(_internals.overall([{ result: "pass" }], null), "INCOMPLETE");
});

test("rank: ties share a rank, only positions 1-10, incomplete results are not ranked", () => {
  const rs = Array.from({ length: 12 }, (_, i) => ({ student: `s${i}`, overallComplete: true, percentage: 100 - i }));
  rs.push({ student: "x", overallComplete: false, percentage: 99.5 });
  rs[1].percentage = 100; // tie for 1st
  const m = _internals.rankMap(rs);
  assert.equal(m.get("s0"), 1);
  assert.equal(m.get("s1"), 1);
  assert.equal(m.get("s2"), 3);
  assert.equal(m.has("x"), false);
  assert.equal(m.get("s9"), 10);
  assert.equal(m.has("s11"), false);
});

test("month-wise attendance fills every session month and computes percentages", () => {
  const rec = (d, status) => ({ date: new Date(d), status });
  const out = _internals.monthWise(
    [rec("2026-04-02T05:00:00", "Present"), rec("2026-04-03T05:00:00", "Absent"), rec("2026-06-02T05:00:00", "Present")],
    { startDate: new Date("2026-04-01T00:00:00"), endDate: new Date("2026-06-30T00:00:00") },
  );
  assert.equal(out.length, 3);
  assert.deepEqual([out[0].present, out[0].absent, out[0].percentage], [1, 1, 50]);
  assert.equal(out[1].working, 0);
  assert.equal(out[1].percentage, null);
  assert.equal(out[2].percentage, 100);
});
