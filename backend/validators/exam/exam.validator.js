"use strict";

const Joi = require("joi");
const {
  EXAM_TYPE_LIST,
  EXAM_STATUS_LIST,
} = require("../../constants/examStatus");

const objectId = Joi.string().pattern(/^[0-9a-fA-F]{24}$/);

const createExamSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100).required(),
  examType: Joi.string().valid(...EXAM_TYPE_LIST).required(),
  session: objectId.required().messages({
    "string.pattern.base": "Invalid session ID",
  }),
  startDate: Joi.date().iso().allow(null),
  endDate: Joi.date().iso().allow(null),
  passPercentage: Joi.number().min(1).max(100).precision(2).default(33),
  instructions: Joi.string().trim().max(3000).allow(""),
  description: Joi.string().trim().max(500).allow(""),
});

const updateExamSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100),
  examType: Joi.string().valid(...EXAM_TYPE_LIST),
  startDate: Joi.date().iso().allow(null),
  endDate: Joi.date().iso().allow(null),
  passPercentage: Joi.number().min(1).max(100).precision(2),
  instructions: Joi.string().trim().max(3000).allow(""),
  description: Joi.string().trim().max(500).allow(""),
}).min(1);

const queryExamSchema = Joi.object({
  session: objectId,
  examType: Joi.string().valid(...EXAM_TYPE_LIST),
  status: Joi.string().valid(...EXAM_STATUS_LIST),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(200).default(50),
});

const changeStatusSchema = Joi.object({
  status: Joi.string().valid(...EXAM_STATUS_LIST).required(),
  reason: Joi.string().trim().max(500).allow(""),
});

const subjectSchema = Joi.object({
  name: Joi.string().trim().min(1).max(60).required(),
  gradeOnly: Joi.boolean().default(false),
  maxMarks: Joi.when("gradeOnly", {
    is: true,
    then: Joi.number().valid(0).default(0),
    otherwise: Joi.number().min(1).max(1000).precision(2).required(),
  }),
  // Ignored: passing marks come from the exam's minimum pass percentage.
  passingMarks: Joi.number().min(0).max(1000).precision(2).default(0),
  internalMax: Joi.number().min(0).max(1000).precision(2).default(0),
  oralMax: Joi.number().min(0).max(1000).precision(2).default(0),
});

const classConfigSchema = Joi.object({
  classIds: Joi.array().items(objectId).min(1).max(100).unique().required(),
  subjects: Joi.array().items(subjectSchema).min(1).max(30).required(),
});

const timetableEntrySchema = Joi.object({
  subjectName: Joi.string().trim().min(1).max(60).required(),
  date: Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .required()
    .messages({ "string.pattern.base": "Date must be YYYY-MM-DD" }),
  remarks: Joi.string().trim().max(300).allow(""),
});

const saveTimetableSchema = Joi.object({
  entries: Joi.array().items(timetableEntrySchema).max(30).required(),
});

const bulkTimetableSchema = Joi.object({
  classIds: Joi.array().items(Joi.string().hex().length(24)).min(1).max(60).required(),
  subjects: Joi.array()
    .items(
      Joi.object({
        subjectName: Joi.string().trim().min(1).max(60).required(),
        date: Joi.string()
          .pattern(/^\d{4}-\d{2}-\d{2}$/)
          .required()
          .messages({ "string.pattern.base": "Date must be YYYY-MM-DD" }),
      }),
    )
    .min(1)
    .max(60)
    .required(),
});

const subjectNameSchema = Joi.object({
  name: Joi.string().trim().min(1).max(60).required(),
});

const updateRollNumberSchema = Joi.object({
  rollNumber: Joi.number().integer().min(1).max(9999).required(),
  reason: Joi.string().trim().min(3).max(300).required(),
});

const admitCardSchema = Joi.object({
  scope: Joi.string().valid("all", "className", "class", "student").required(),
  className: Joi.when("scope", {
    is: "className",
    then: Joi.string().trim().min(1).max(60).required(),
    otherwise: Joi.forbidden(),
  }),
  classId: Joi.when("scope", {
    is: Joi.valid("class", "student"),
    then: objectId.required(),
    otherwise: Joi.forbidden(),
  }),
  studentId: Joi.when("scope", {
    is: "student",
    then: objectId.required(),
    otherwise: Joi.forbidden(),
  }),
});

const saveMarksSchema = Joi.object({
  entries: Joi.array()
    .items(
      Joi.object({
        studentId: objectId.required(),
        attendance: Joi.string().valid("present", "absent").required(),
        marks: Joi.number().min(0).max(1000).precision(2).allow(null),
        internalMarks: Joi.number().min(0).max(1000).precision(2).allow(null),
        oralMarks: Joi.number().min(0).max(1000).precision(2).allow(null),
        grade: Joi.string().valid("A+", "A", "B+", "B", "C+", "C", "D").allow(null),
        remarks: Joi.string().trim().max(200).allow(""),
        loadedAt: Joi.date().iso().allow(null),
      }),
    )
    .min(1)
    .max(300)
    .required(),
});

const reopenMarksSchema = Joi.object({
  reason: Joi.string().trim().min(3).max(500).required(),
});

const correctMarksSchema = Joi.object({
  entries: Joi.array()
    .items(
      Joi.object({
        studentId: objectId.required(),
        attendance: Joi.string().valid("present", "absent").required(),
        marks: Joi.number().min(0).max(1000).precision(2).allow(null),
        internalMarks: Joi.number().min(0).max(1000).precision(2).allow(null),
        oralMarks: Joi.number().min(0).max(1000).precision(2).allow(null),
        grade: Joi.string().valid("A+", "A", "B+", "B", "C+", "C", "D").allow(null),
        remarks: Joi.string().trim().max(200).allow(""),
      }),
    )
    .min(1)
    .max(300)
    .required(),
  reason: Joi.string().trim().min(3).max(500).required(),
});

const unlockMarksSchema = Joi.object({
  reason: Joi.string().trim().min(3).max(500).required(),
});

const withdrawResultsSchema = Joi.object({
  reason: Joi.string().trim().min(3).max(500).required(),
});

const publishResultsSchema = Joi.object({
  confirm: Joi.boolean().valid(true).required(),
});

const reportCardQuerySchema = Joi.object({
  sessionId: objectId.required(),
  classId: objectId.required(),
});

const reportQuerySchema = Joi.object({
  examId: objectId,
  classId: objectId,
  subjectKey: Joi.string().trim().max(80),
  result: Joi.string().valid("pass", "fail", "absent"),
  scholarNumber: Joi.string().trim().max(40),
});

const reportCardTeacherQuerySchema = Joi.object({ sessionId: objectId.required() });

const reportCardEntries = (extra) =>
  Joi.array()
    .items(Joi.object({ studentId: objectId.required(), ...extra }))
    .min(1)
    .max(300)
    .required();

const saveReportCardAdminSchema = Joi.object({
  sessionId: objectId.required(),
  classId: objectId.required(),
  entries: reportCardEntries({
    remark: Joi.string().trim().allow("").max(120),
    promotedTo: Joi.string().trim().allow("").max(60),
  }),
});

const saveReportCardRemarksSchema = Joi.object({
  sessionId: objectId.required(),
  entries: reportCardEntries({ remark: Joi.string().trim().allow("").max(120).required() }),
});

const rankApprovalSchema = Joi.object({ sessionId: objectId.required(), classId: objectId.required() });

module.exports = {
  reportQuerySchema,
  reportCardQuerySchema,
  reportCardTeacherQuerySchema,
  saveReportCardAdminSchema,
  saveReportCardRemarksSchema,
  rankApprovalSchema,
  withdrawResultsSchema,
  publishResultsSchema,
  correctMarksSchema,
  unlockMarksSchema,
  saveMarksSchema,
  reopenMarksSchema,
  admitCardSchema,
  updateRollNumberSchema,
  saveTimetableSchema,
  subjectNameSchema,
  bulkTimetableSchema,
  createExamSchema,
  updateExamSchema,
  queryExamSchema,
  changeStatusSchema,
  classConfigSchema,
};
