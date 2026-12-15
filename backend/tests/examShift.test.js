"use strict";
process.env.JWT_SECRET ||= "t";
process.env.JWT_REFRESH_SECRET ||= "t";
process.env.MONGODB_URI ||= "mongodb://localhost/none";
const test = require("node:test");
const assert = require("node:assert");

const ExamRollNumber = require("../models/exam/ExamRollNumber.model");
const ExamMarks = require("../models/exam/ExamMarks.model");
const ExamResult = require("../models/exam/ExamResult.model");
const ExamReportCardMeta = require("../models/exam/ExamReportCardMeta.model");
const ExamClassConfig = require("../models/exam/ExamClassConfig.model");
const { moveStudentExamData } = require("../services/exam/examShift.service");

const A = { _id: "A", name: "LKG", section: "A" };
const B = { _id: "B", name: "LKG", section: "B" };
const UKG = { _id: "U", name: "UKG", section: "A" };
const student = { _id: "s1" };

const stub = ({ topRoll = 7, configured = ["e1"] } = {}) => {
  const calls = { roll: null, marks: null, results: null, meta: null };
  ExamRollNumber.findOne = (q) =>
    q.student
      ? Promise.resolve({ _id: "r1", session: "ses", rollNumber: 3 })
      : { sort: () => ({ select: () => ({ lean: async () => ({ rollNumber: topRoll }) }) }) };
  ExamRollNumber.updateOne = async (_f, u) => { calls.roll = u; };
  ExamMarks.distinct = async () => ["e1", "e2"];
  ExamResult.distinct = async () => ["e1"];
  ExamClassConfig.find = () => ({ select: () => ({ lean: async () => configured.map((e) => ({ exam: e })) }) });
  ExamMarks.updateMany = async (f, u) => { calls.marks = { f, u }; return { modifiedCount: 5 }; };
  ExamResult.updateMany = async (f, u) => { calls.results = { f, u }; return { modifiedCount: 1 }; };
  ExamReportCardMeta.updateMany = async (f, u) => { calls.meta = { f, u }; };
  return calls;
};

test("section shift moves roll number, marks, results and report-card fields", async () => {
  const calls = stub();
  const out = await moveStudentExamData({ student, sourceClass: A, targetClass: B });
  assert.equal(out.moved, true);
  assert.equal(out.rollNumber, 8); // next free number in LKG-B
  assert.equal(calls.roll.$set.class, "B");
  assert.equal(calls.roll.$push.history.rollNumber, 3); // old number kept in history
  assert.deepEqual(calls.marks.f.exam.$in, ["e1"]); // only exams configured for LKG-B
  assert.equal(calls.marks.u.$set.rollNumber, 8);
  assert.equal(calls.results.u.$set.class, "B");
  assert.equal(calls.meta.u.$set.class, "B");
  assert.equal(out.skippedExams, 1);
});

test("shift to a different class leaves exam records where they are", async () => {
  const calls = stub();
  const out = await moveStudentExamData({ student, sourceClass: A, targetClass: UKG });
  assert.equal(out.moved, false);
  assert.equal(calls.roll, null);
  assert.equal(calls.marks, null);
});
