"use strict";
require("./helpers");
process.env.MONGODB_URI ||= "mongodb://placeholder/none";
process.env.JWT_SECRET ||= "x";
process.env.JWT_REFRESH_SECRET ||= "y";
const test = require("node:test");
const assert = require("node:assert/strict");
const ExamResult = require("../models/exam/ExamResult.model");
const access = require("../services/exam/examAccess.service");

// ExamResult.exists is replaced so the rule is tested without a database.
const withStatuses = async (present, fn) => {
  const original = ExamResult.exists;
  ExamResult.exists = async (q) => (present.includes(q.status) ? { _id: "x" } : null);
  try {
    return await fn();
  } finally {
    ExamResult.exists = original;
  }
};

test("result is closed only when it is calculated but hidden", async () => {
  assert.equal(await withStatuses([], () => access.isResultClosed("e", "c")), false);
  assert.equal(await withStatuses(["published"], () => access.isResultClosed("e", "c")), false);
  assert.equal(await withStatuses(["prepared"], () => access.isResultClosed("e", "c")), true);
});

test("a closed result stops the class teacher with a contact-admin message", async () => {
  await withStatuses(["prepared"], async () => {
    await assert.rejects(() => access.assertResultNotClosed("e", "c"), (err) => {
      assert.equal(err.statusCode, 403);
      assert.match(err.message, /closed by the Admin/);
      return true;
    });
  });
  await withStatuses(["published"], () => access.assertResultNotClosed("e", "c"));
});

test("a class that is done does not keep showing 'Marks Entry In Progress'", () => {
  const { classStatusOf } = require("../services/exam/examAccess.service");
  const exam = { status: "marks_entry_in_progress" };
  assert.equal(classStatusOf(exam, true, false, "locked"), "results_published");
  assert.equal(classStatusOf(exam, false, true, "locked"), "result_closed");
  assert.equal(classStatusOf(exam, false, false, "locked"), "marks_locked");
  assert.equal(classStatusOf(exam, false, false, "submitted"), "marks_submitted");
  assert.equal(classStatusOf(exam, false, false, "draft"), "marks_entry_in_progress");
  assert.equal(classStatusOf({ status: "ongoing" }, false, false, undefined), "ongoing");
});
