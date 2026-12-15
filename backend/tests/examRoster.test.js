"use strict";
process.env.JWT_SECRET ||= "t";
process.env.JWT_REFRESH_SECRET ||= "t";
process.env.MONGODB_URI ||= "mongodb://localhost/none";
const test = require("node:test");
const assert = require("node:assert");

const ExamRollNumber = require("../models/exam/ExamRollNumber.model");
const Student = require("../models/Student.model");
const examRollNumber = require("../services/exam/examRollNumber.service");
const examMarks = require("../services/exam/examMarks.service");

const chain = (value) => {
  const q = { sort: () => q, select: () => q, lean: async () => value };
  return q;
};

test("marks entry list shows only students who belong to the class now", async () => {
  examRollNumber.ensureForClass = async () => {};
  // roll records of class B: s1 still lives in B, s2 was shifted to A
  ExamRollNumber.find = () =>
    chain([
      { student: "s1", rollNumber: 1 },
      { student: "s2", rollNumber: 2 },
    ]);
  Student.find = () => chain([{ _id: "s1", name: "One", scholarNumber: "1", status: "Active" }]);
  const roster = await examMarks._roster({ session: "ses" }, "B");
  assert.deepEqual(roster.rolls.map((r) => r.student), ["s1"]);
  assert.deepEqual(roster.active.map((r) => r.student), ["s1"]);
  assert.equal(roster.missingRoll.length, 0);
});
