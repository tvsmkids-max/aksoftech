"use strict";
require("./helpers");
process.env.MONGODB_URI ||= "mongodb://placeholder/none";
process.env.JWT_SECRET ||= "x";
process.env.JWT_REFRESH_SECRET ||= "y";
const test = require("node:test");
const assert = require("node:assert/strict");
const svc = require("../services/exam/halfYearlyDashboard.service");

const subj = (name, marks, w, i, o) => ({ subjectKey: name, subjectName: name, maxMarks: 50, attendance: "present", marks, writtenMarks: w, internalMarks: i, oralMarks: o, internalMax: 10, oralMax: 5, gradeOnly: false, percentage: (100 * marks) / 50 });
const res = (cls, id, name, pct, att = "present", complete = true) => ({
  class: cls, student: id, version: 1, status: "published", studentName: name, scholarNumber: String(id),
  overallComplete: complete, percentage: pct, subjects: [subj("English", Math.round(pct / 2), Math.round(pct / 2) - 6, 4, 2)],
});

test("grades follow the dashboard bands", () => {
  assert.deepEqual([95, 85, 75, 65, 55, 40].map(svc.gradeOf), ["A+", "A", "B", "C", "D", "F"]);
});

test("latestPerStudent keeps the highest version", () => {
  const out = svc.latestPerStudent([{ student: "a", version: 1 }, { student: "a", version: 3 }, { student: "b", version: 2 }]);
  assert.equal(out.find((r) => r.student === "a").version, 3);
});

test("buildData: averages, grades, fails, incomplete and at-risk", () => {
  const classes = [{ _id: "c1", name: "VI", section: "A", displayOrder: 1 }, { _id: "c2", name: "Nursery", section: "", displayOrder: 0 }];
  const results = [res("c1", "s1", "A", 92), res("c1", "s2", "B", 45), res("c1", "s3", "C", null, "present", false), res("c2", "s4", "D", 70)];
  const attendance = new Map([["s1", 50], ["s2", 40], ["s4", 30]]);
  const d = svc.buildData({ classes, results, attendance, workingDays: 60, meta: { school: "S", session: "2026-27", exam: "Half Yearly", range: "", generated: "2026-12-08" } });
  assert.equal(d.school.total, 3);
  assert.equal(d.school.incomplete, 1);
  assert.equal(d.school.failed, 1);
  assert.equal(d.school.a_plus, 1);
  assert.equal(d.classes[0].cls, "Nursery"); // displayOrder first
  assert.equal(d.classes[1].avg, 68.5);
  assert.equal(d.school.avg, 69);
  const ids = d.at_risk.map((s) => s.name);
  assert.deepEqual(ids, ["B", "D"]); // B failed + low attendance, D low attendance (50%)
  assert.ok(d.at_risk[0].flags.includes("Failed"));
  assert.ok(d.at_risk[1].flags.includes("Critical attendance"));
  const e = d.subjects["VI - A"][0];
  assert.equal(e.o_max, 15);
  assert.equal(e.w_max, 35);
});

test("render embeds data safely (no </script> break-out) and fills placeholders", () => {
  const meta = { school: 'Evil </script><b>', session: "2026-27", exam: "Half Yearly", range: "I to VII", generated: "2026-12-08" };
  const d = svc.buildData({ classes: [{ _id: "c", name: "I", section: "", displayOrder: 0 }], results: [res("c", "s", "</script>X", 80)], attendance: new Map(), workingDays: 0, meta });
  const html = svc.render(d);
  assert.ok(!html.includes("{{"));
  assert.ok(!html.includes("</script>X"));
  assert.ok(html.includes("Evil &lt;/script&gt;"));
});
