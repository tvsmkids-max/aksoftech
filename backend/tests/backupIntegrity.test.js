"use strict";
require("./helpers");
process.env.MONGODB_URI ||= "mongodb://placeholder/none";
process.env.JWT_SECRET ||= "x";
process.env.JWT_REFRESH_SECRET ||= "y";
const test = require("node:test");
const assert = require("node:assert/strict");
const svc = require("../services/backup.service");

const make = () => {
  const data = { students: [{ _id: "1", name: "A" }, { _id: "2", name: "B" }], examMarks: [{ _id: "m1" }], schoolProfile: [] };
  return {
    metadata: { version: "1.0.0", source: "TVSMNEPA-Backup-v1", stats: { students: 2, examMarks: 1, schoolProfile: 0 }, checksum: svc.checksum(data) },
    data,
  };
};

test("an untouched backup validates, survives a JSON round trip and lists exam data", async () => {
  const b = JSON.parse(JSON.stringify(make()));
  const v = await svc.validateBackup(b);
  assert.equal(v.valid, true);
  assert.equal(v.verified, true);
  const marks = v.collections.find((c) => c.key === "examMarks");
  assert.equal(marks.count, 1);
  assert.equal(marks.group, "Exams");
});

test("a changed or truncated file is rejected", async () => {
  const cut = make();
  cut.data.students.pop();
  await assert.rejects(() => svc.validateBackup(cut), /students has 1 records but the backup says 2/);
  const edited = make();
  edited.data.students[0].name = "Z";
  await assert.rejects(() => svc.validateBackup(edited), /checksum/);
});

test("every exam collection is part of the backup list", () => {
  const names = require("../services/backup.service");
  assert.ok(names);
  const src = require("fs").readFileSync(require.resolve("../services/backup.service"), "utf8");
  for (const k of ["exams", "examClassConfigs", "examTimetableEntries", "examRollNumbers", "examSubjects", "examMarks", "examMarksSubmissions", "examResults", "examReportCardMeta", "examRankApprovals", "examAuditLogs"]) {
    assert.ok(src.includes(`name: "${k}"`), k);
  }
});
