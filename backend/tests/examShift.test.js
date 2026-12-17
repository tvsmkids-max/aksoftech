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
const Attendance = require("../models/Attendance.model");
const Student = require("../models/Student.model");
const { moveStudentExamData, moveStudentsExamData } = require("../services/exam/examShift.service");

const A = { _id: "A", name: "LKG", section: "A" };
const B = { _id: "B", name: "LKG", section: "B" };
const UKG = { _id: "U", name: "UKG", section: "A" };
const student = { _id: "s1" };

const chain = (value) => {
  const q = { sort: () => q, select: () => q, lean: async () => value, then: (res, rej) => Promise.resolve(value).then(res, rej) };
  return q;
};

const stub = ({ topRoll = 7, recs, existingTarget } = {}) => {
  const calls = { roll: null, marks: null, results: null, meta: null, attendance: null };
  const records = recs || [
    { _id: "r1", session: "ses", rollNumber: 3, student: "s1" },
    { _id: "r2", session: "ses", rollNumber: 5, student: "s2" },
  ];
  ExamRollNumber.find = (q) => chain(q && q.class === "B" ? (existingTarget || []) : records);
  ExamRollNumber.findOne = () => chain({ rollNumber: topRoll });
  ExamRollNumber.bulkWrite = async (ops) => { calls.roll = ops; };
  ExamMarks.distinct = async () => ["e1", "e2"];
  ExamResult.distinct = async () => ["e1"];
  Student.distinct = async () => ["ses"];
  Attendance.updateMany = async (f, u) => { calls.attendance = { f, u }; return { modifiedCount: 12 }; };
  ExamMarks.find = () => ({ lean: async () => [{ student: "s1", exam: "e1", session: "ses", marks: 7 }] });
  ExamResult.find = () => ({ lean: async () => [] });
  ExamReportCardMeta.find = () => ({ lean: async () => [] });
  ExamMarks.bulkWrite = async (ops) => { calls.marks = ops; return { modifiedCount: 5 }; };
  ExamResult.bulkWrite = async (ops) => { calls.results = ops; return { modifiedCount: 2 }; };
  ExamReportCardMeta.updateMany = async (f, u) => { calls.meta = { f, u }; };
  calls.approvals = null;
  require("../models/exam/ExamRankApproval.model").deleteMany = async (f) => { calls.approvals = f; };
  return calls;
};

test("section shift moves roll numbers, marks, results and report-card fields in a few batched queries", async () => {
  const calls = stub();
  const out = await moveStudentsExamData({ students: [{ _id: "s1" }, { _id: "s2" }], sourceClass: A, targetClass: B });
  assert.equal(out.moved, true);
  assert.equal(out.rolls.get("s1"), 8); // next free numbers in LKG-B, old order kept
  assert.equal(out.rolls.get("s2"), 9);
  assert.equal(calls.roll[0].updateOne.filter.class, "A"); // only ever moves a record that is still in the old section
  assert.equal(calls.roll[0].updateOne.update.$push.history.rollNumber, 3); // old number kept in history
  assert.deepEqual(calls.marks[0].updateMany.filter.exam.$in, ["e1", "e2"]); // every exam moves with the student
  assert.equal(calls.attendance.u.$set.class, "B"); // attendance of the current session follows
  assert.equal(calls.attendance.f.class, "A");
  assert.equal(out.attendance, 12);
  assert.equal(calls.marks[1].updateMany.update.$set.rollNumber, 9);
  assert.equal(calls.results[0].updateMany.update.$set.class, "B");
  assert.equal(calls.meta.u.$set.class, "B");
  assert.deepEqual(calls.approvals.class.$in, ["A", "B"]); // rank approval of both classes is withdrawn
});

test("single-student wrapper returns the new roll number", async () => {
  stub({ recs: [{ _id: "r1", session: "ses", rollNumber: 3, student: "s1" }] });
  const out = await moveStudentExamData({ student, sourceClass: A, targetClass: B });
  assert.equal(out.rollNumber, 8);
});

test("shift to a different class (LKG -> UKG) moves attendance and exam data too", async () => {
  const calls = stub();
  const out = await moveStudentsExamData({ students: [{ _id: "s1" }], sourceClass: A, targetClass: UKG });
  assert.equal(out.moved, true);
  assert.equal(calls.attendance.u.$set.class, "U");
  assert.equal(calls.marks[0].updateMany.update.$set.class, "U");
  assert.equal(calls.results[0].updateMany.update.$set.class, "U");
});

test("moving to the same class does nothing", async () => {
  const calls = stub();
  const out = await moveStudentsExamData({ students: [{ _id: "s1" }], sourceClass: A, targetClass: A });
  assert.equal(out.moved, false);
  assert.equal(calls.attendance, null);
});

test("a student who already has a roll number in the new section keeps it and nothing is overwritten", async () => {
  const calls = stub({ existingTarget: [{ student: "s1", rollNumber: 2 }] });
  const out = await moveStudentsExamData({ students: [{ _id: "s1" }, { _id: "s2" }], sourceClass: A, targetClass: B });
  assert.equal(out.rolls.get("s1"), 2); // existing number kept
  assert.equal(out.rolls.get("s2"), 8); // only s2's record moves
  assert.equal(calls.roll.length, 1);
  assert.equal(calls.marks[0].updateMany.update.$set.rollNumber, 2); // s1's marks use the existing number
});

test("a clash in the new section does not stop the move", async () => {
  stub();
  ExamResult.bulkWrite = async () => {
    const e = new Error("E11000 duplicate key");
    e.code = 11000;
    throw e;
  };
  const out = await moveStudentsExamData({ students: [{ _id: "s1" }], sourceClass: A, targetClass: B });
  assert.equal(out.moved, true);
});

test("moving to a different class deletes the old marks, reopens marks entry, keeps roll and attendance", async () => {
  const calls = stub();
  const recsAll = [{ _id: "r1", session: "ses", rollNumber: 3, student: "s1" }];
  ExamRollNumber.find = (q) => chain(q && q.class === "C" ? [] : recsAll);
  const del = [];
  ExamMarks.distinct = async () => ["e1"];
  ExamMarks.deleteMany = async () => { del.push("marks"); return { deletedCount: 6 }; };
  ExamResult.deleteMany = async () => { del.push("results"); return { deletedCount: 2 }; };
  ExamReportCardMeta.deleteMany = async () => { del.push("meta"); return { deletedCount: 1 }; };
  const ExamMarksSubmission = require("../models/exam/ExamMarksSubmission.model");
  let reopened = null;
  ExamMarksSubmission.find = () => chain([{ _id: "sub1" }]);
  ExamMarksSubmission.updateMany = async (f, u) => { reopened = u; };
  const out = await moveStudentsExamData({ students: [{ _id: "s1" }], sourceClass: A, targetClass: { _id: "C", name: "UKG", section: "A" }, resetMarks: true });
  assert.equal(out.reset, true);
  assert.equal(out.marksDeleted, 6);
  assert.equal(out.examsReopened, 1);
  assert.equal(reopened.$set.status, "draft");
  assert.equal(calls.marks, null); // old marks are not moved
  assert.equal(calls.attendance.u.$set.class, "C"); // attendance stays with the student
  assert.deepEqual(del, ["marks", "results", "meta"]);
});
