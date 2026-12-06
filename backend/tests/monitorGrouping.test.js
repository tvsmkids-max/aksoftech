"use strict";
require("./helpers");
process.env.MONGODB_URI ||= "mongodb://placeholder/none";
process.env.JWT_SECRET ||= "x";
process.env.JWT_REFRESH_SECRET ||= "y";
const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");

const Exam = require("../models/exam/Exam.model");
const ExamClassConfig = require("../models/exam/ExamClassConfig.model");
const ExamRollNumber = require("../models/exam/ExamRollNumber.model");
const ExamMarks = require("../models/exam/ExamMarks.model");
const ExamMarksSubmission = require("../models/exam/ExamMarksSubmission.model");
const ExamResult = require("../models/exam/ExamResult.model");
const Student = require("../models/Student.model");
const svc = require("../services/exam/examMarks.service");

const q = (result) => ({ populate() { return this; }, select() { return this; }, lean() { return this; }, then: (a, b) => Promise.resolve(result).then(a, b) });
const id = () => new mongoose.Types.ObjectId();

test("monitor counts marks per class and subject (grouped, not re-filtered)", async () => {
  const exam = { _id: id(), name: "HY", examType: "half_yearly", status: "marks_entry_in_progress", session: { _id: id(), name: "26" } };
  const c1 = id(), c2 = id();
  const [a, b, c] = [id(), id(), id()]; // a,b in class 1 ; c in class 2
  const cfg = (cls, name, subs) => ({ class: { _id: cls, name, section: "A", displayOrder: 1 }, subjects: subs });
  const sub = (k) => ({ nameKey: k, name: k, maxMarks: 50, passingMarks: 17 });
  const orig = [Exam.findById, ExamClassConfig.find, ExamRollNumber.find, Student.find, ExamMarksSubmission.find, ExamMarks.find, ExamResult.aggregate];
  Exam.findById = () => q(exam);
  ExamClassConfig.find = () => q([cfg(c1, "LKG", [sub("eng"), sub("math")]), cfg(c2, "UKG", [sub("eng")])]);
  ExamRollNumber.find = () => q([{ class: c1, student: a }, { class: c1, student: b }, { class: c2, student: c }]);
  Student.find = () => q([{ _id: a, class: c1 }, { _id: b, class: c1 }, { _id: c, class: c2 }]);
  ExamMarksSubmission.find = () => q([{ class: c1, status: "locked" }]);
  ExamMarks.find = () => q([
    { class: c1, subjectKey: "eng", student: a, marks: 40, status: "submitted" },
    { class: c1, subjectKey: "eng", student: b, attendance: "absent", status: "submitted" },
    { class: c1, subjectKey: "math", student: a, marks: 30, status: "draft" },
    { class: c2, subjectKey: "eng", student: c, marks: 10, status: "draft" },
  ]);
  ExamResult.aggregate = async () => [{ _id: c1, students: 2, published: 2 }];
  try {
    const out = await svc.monitor(String(id()));
    const l = out.classes.find((x) => String(x.class._id) === String(c1));
    const u = out.classes.find((x) => String(x.class._id) === String(c2));
    assert.equal(l.totalStudents, 2);
    assert.deepEqual([l.subjects[0].entered, l.subjects[0].absent, l.subjects[0].submitted], [2, 1, 2]);
    assert.deepEqual([l.subjects[1].entered, l.subjects[1].pending, l.subjects[1].draft], [1, 1, 1]);
    assert.equal(l.result, "open");
    assert.equal(l.submission.status, "locked");
    assert.equal(u.totalStudents, 1);
    assert.deepEqual([u.subjects[0].entered, u.subjects[0].draft], [1, 1]);
    assert.equal(u.result, "none");
    assert.equal(out.summary.locked, 1);
  } finally {
    [Exam.findById, ExamClassConfig.find, ExamRollNumber.find, Student.find, ExamMarksSubmission.find, ExamMarks.find, ExamResult.aggregate] = orig;
  }
});
