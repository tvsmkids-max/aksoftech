"use strict";
require("./helpers");
process.env.MONGODB_URI ||= "mongodb://placeholder/none";
process.env.JWT_SECRET ||= "x";
process.env.JWT_REFRESH_SECRET ||= "y";
const test = require("node:test");
const assert = require("node:assert/strict");
// Patch the audit writer before the service loads (the service destructures it).
require("../middlewares/audit.middleware").createAuditLog = async () => {};
const svc = require("../services/backup.service");

test("streamed backup is valid JSON, has a matching checksum, and validates like a normal backup", async () => {
  const rows = (name) => (name === "students" ? [{ _id: "1", name: "A   \"q\"" }, { _id: "2", name: "B" }] : name === "examMarks" ? [{ _id: "m1", n: 5 }] : []);
  for (const c of svc.BACKUP_MODELS) {
    const list = rows(c.name);
    c.model.find = () => ({ lean: () => ({ cursor: async function* () { for (const d of list) yield d; } }) });
  }
  svc._schoolProfile = async () => [{ _id: "p", name: "School" }];
  svc._getSchoolInfo = async () => ({ name: "School" });
  svc._updateLastBackupTime = async () => {};

  const chunks = [];
  const meta = await svc.streamBackup({ _id: "u", name: "Admin", role: "admin" }, {}, async (t) => { chunks.push(t); });
  const file = JSON.parse(chunks.join(""));

  assert.equal(file.metadata.checksum, meta.checksum);
  assert.equal(file.metadata.checksum, svc.checksum(file.data)); // same rule validateBackup uses
  assert.equal(file.data.students.length, 2);
  assert.equal(file.data.students[0].name, "A   \"q\"");
  assert.equal(file.metadata.stats.students, 2);
  assert.equal(file.metadata.stats.schoolProfile, 1);
  assert.equal(file.metadata.totalDocuments, 4);

  const v = await svc.validateBackup(file);
  assert.equal(v.valid, true);
  assert.equal(v.verified, true);
});
