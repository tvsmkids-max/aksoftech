"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { stub, fresh } = require("./helpers");

const calls = [];
stub("middlewares/audit.middleware", { createAuditLog: async (a) => calls.push(a) });
stub("utils/logger", { error() {}, warn() {}, info() {}, debug() {} });
const { logExamAudit } = fresh("services/exam/examAudit.service");
const user = { _id: "u1", name: "Admin", role: "admin" };

test("exam events go to the system activity log, mapped to its actions", async () => {
  const cases = [
    ["EXAM_CREATED", "CREATE"], ["EXAM_DELETED", "DELETE"], ["EXAM_CLASS_CONFIG_REMOVED", "DELETE"],
    ["MARKS_LOCKED", "LOCK"], ["MARKS_UNLOCKED", "UNLOCK"], ["MARKS_REOPENED", "UNLOCK"],
    ["RESULTS_PUBLISHED", "UPDATE"], ["MARKS_SAVED", "UPDATE"],
  ];
  for (const [a, expected] of cases) {
    calls.length = 0;
    await logExamAudit({ exam: "e1", action: a, user, reason: "why" });
    assert.strictEqual(calls[0].action, expected, a);
    assert.strictEqual(calls[0].module, "Examination");
    assert.strictEqual(calls[0].resourceId, "e1");
    assert.match(calls[0].description, /why/);
  }
});

test("a missing user or a failing log never throws into the exam action", async () => {
  calls.length = 0;
  await logExamAudit({ exam: "e1", action: "EXAM_UPDATED", user: null });
  assert.strictEqual(calls.length, 0);
  stub("middlewares/audit.middleware", { createAuditLog: async () => { throw new Error("db down"); } });
  const { logExamAudit: bad } = fresh("services/exam/examAudit.service");
  await bad({ exam: "e1", action: "EXAM_UPDATED", user });
});
