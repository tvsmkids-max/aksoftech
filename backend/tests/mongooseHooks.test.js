"use strict";
// Mongoose 9 no longer passes `next` to hooks. A hook that still calls it fails
// with "next is not a function" (this broke attendance marking). These run each
// model's own hooks without a database.
const test = require("node:test");
const assert = require("node:assert");

const Attendance = require("../models/Attendance.model");
const AcademicSession = require("../models/AcademicSession.model");
const ExamTimetableEntry = require("../models/exam/ExamTimetableEntry.model");
const Exam = require("../models/exam/Exam.model");
const ExamAuditLog = require("../models/exam/ExamAuditLog.model");

const ID = () => new (require("mongoose").Types.ObjectId)();

test("Attendance: validate and pre-save hooks run without next", async () => {
  const doc = new Attendance({ class: ID(), student: ID(), session: ID(), date: new Date(), status: require("../constants/attendanceStatus").ATTENDANCE_STATUS_LIST[0], markedBy: ID() });
  await doc.validate();
  // Run the save hooks only (no connection): execPre is how Mongoose runs them.
  await doc.constructor.schema.s.hooks.execPre("save", doc, []);
  assert.strictEqual(doc.date.getHours(), 0, "date is normalised to start of day");
});

test("Exam and timetable validate hooks run without next", async () => {
  const exam = new Exam({ name: "  Half Yearly ", session: ID(), examType: "half_yearly", startDate: new Date("2026-12-10"), endDate: new Date("2026-12-01") });
  await assert.rejects(exam.validate(), /End date cannot be before start date/);
  const tt = new ExamTimetableEntry({ exam: ID(), class: ID(), subjectName: "Maths", date: "2026-12-10", startTime: "10:00", endTime: "09:00" });
  await assert.rejects(tt.validate(), /End time must be after start time/);
});

test("Academic session pre-save hook runs without next", async () => {
  const doc = new AcademicSession({ name: "2026-27", isActive: false });
  await doc.constructor.schema.s.hooks.execPre("save", doc, []);
});

test("Audit log stays append-only", async () => {
  await assert.rejects(ExamAuditLog.schema.s.hooks.execPre("updateOne", {}, []), /append-only/);
});
