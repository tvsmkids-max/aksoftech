"use strict";

const Joi = require("joi");

const { STUDENT_STATUS_LIST } = require("../constants/studentStatus");

const objectId = Joi.string().pattern(/^[0-9a-fA-F]{24}$/);


// Sensitive ID: spaces/dashes are ignored; a value still containing "*" is the masked display
// sent back unchanged and is ignored by the service (it means "leave as is").
const idField = (re, msg) =>
  Joi.string()
    .trim()
    .allow("")
    .custom((v, helpers) => {
      if (v === "" || v.includes("*")) return v;
      const clean = v.replace(/[\s-]/g, "");
      return re.test(clean) ? clean : helpers.message(msg);
    });


// ═══════════════════════════════════════════════════════════════════
//  CREATE STUDENT (rollNumber removed)
// ═══════════════════════════════════════════════════════════════════
const createStudentSchema = Joi.object({
  scholarNumber: Joi.string().trim().uppercase().min(1).max(30).required(),
  name: Joi.string().trim().min(2).max(100).required(),
  fatherName: Joi.string().trim().min(2).max(100).required(),
  motherName: Joi.string().trim().min(2).max(100).required(),
  mobile: Joi.string()
    .trim()
    .allow("")
    .optional()
    .pattern(/^[6-9]\d{9}$/)
    .messages({
      "string.pattern.base": "Mobile must be 10 digits starting with 6-9",
    }),
  alternateMobile: Joi.string().allow(""),
  dob: Joi.date().less("now").required(),
  gender: Joi.string().valid("Male", "Female", "Other").required(),
  address: Joi.string().trim().min(5).max(500).required(),
  class: objectId.required(),
  section: Joi.string().trim().required(),
  session: objectId.required(),
  admissionDate: Joi.date().required(),
  bloodGroup: Joi.string()
    .valid("A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-", "")
    .allow(""),
  category: Joi.string()
    .valid("General", "OBC", "SC", "ST", "EWS", "")
    .allow(""),
  religion: Joi.string().trim().allow(""),
  aadharNumber: idField(/^\d{12}$/, "Aadhaar must be exactly 12 digits"),
  penNumber: idField(/^[A-Za-z0-9]{6,20}$/, "PEN must be 6-20 letters or digits"),
  samagraId: idField(/^\d{6,12}$/, "Samagra ID must be 6-12 digits"),
  apaarId: idField(/^[A-Za-z0-9]{8,20}$/, "APAAR ID must be 8-20 letters or digits"),
});

// ═══════════════════════════════════════════════════════════════════
//  UPDATE STUDENT (rollNumber removed, scholarNumber now editable)
// ═══════════════════════════════════════════════════════════════════
const updateStudentSchema = Joi.object({
  scholarNumber: Joi.string().trim().uppercase().min(1).max(30),
  name: Joi.string().trim().min(2).max(100),
  fatherName: Joi.string().trim().min(2).max(100),
  motherName: Joi.string().trim().min(2).max(100),
  mobile: Joi.string().pattern(/^[6-9]\d{9}$/),
  alternateMobile: Joi.string().allow(""),
  dob: Joi.date().less("now"),
  gender: Joi.string().valid("Male", "Female", "Other"),
  address: Joi.string().trim().min(5).max(500),
  class: objectId,
  section: Joi.string().trim(),
  bloodGroup: Joi.string()
    .valid("A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-", "")
    .allow(""),
  category: Joi.string()
    .valid("General", "OBC", "SC", "ST", "EWS", "")
    .allow(""),
  religion: Joi.string().trim().allow(""),
  aadharNumber: idField(/^\d{12}$/, "Aadhaar must be exactly 12 digits"),
  penNumber: idField(/^[A-Za-z0-9]{6,20}$/, "PEN must be 6-20 letters or digits"),
  samagraId: idField(/^\d{6,12}$/, "Samagra ID must be 6-12 digits"),
  apaarId: idField(/^[A-Za-z0-9]{8,20}$/, "APAAR ID must be 8-20 letters or digits"),
}).min(1);

// ═══════════════════════════════════════════════════════════════════
//  UPDATE STATUS (unchanged)
// ═══════════════════════════════════════════════════════════════════
const updateStudentStatusSchema = Joi.object({
  status: Joi.string()
    .valid(...STUDENT_STATUS_LIST)
    .required(),
  statusRemark: Joi.string()
    .trim()
    .max(500)
    .when("status", {
      is: "Inactive",
      then: Joi.required().messages({
        "any.required": "Remark is required when marking student as Inactive",
      }),
      otherwise: Joi.optional().allow(""),
    }),
  statusDate: Joi.date().default(() => new Date()),
});

// ═══════════════════════════════════════════════════════════════════
//  QUERY / LIST STUDENTS (Failsafe Senior Updates)
//  - Increased limit boundary to 10000 for exports
//  - Added .unknown(true) to completely bypass auxiliary query keys
//  - Set default sort to "name"
// ═══════════════════════════════════════════════════════════════════
const queryStudentSchema = Joi.object({
  session: objectId,
  class: objectId,
  section: Joi.string().trim(),
  status: Joi.string().valid(...STUDENT_STATUS_LIST),
  search: Joi.string().trim().allow(""),
  gender: Joi.string().valid("Male", "Female", "Other"),
  category: Joi.string().valid("General", "OBC", "SC", "ST", "EWS"),
  bloodGroup: Joi.string().valid(
    "A+",
    "A-",
    "B+",
    "B-",
    "O+",
    "O-",
    "AB+",
    "AB-",
  ),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(10000).default(24), // Max increased for exports
  sort: Joi.string().default("name"), // Sorting default to name
}).unknown(true); // Failsafe pass for frontend tracking parameters

// ═══════════════════════════════════════════════════════════════════
//  BULK DELETE (unchanged)
// ═══════════════════════════════════════════════════════════════════
const bulkDeleteSchema = Joi.object({
  ids: Joi.array().items(objectId).min(1).max(100).required().messages({
    "array.min": "At least 1 student must be selected",
    "array.max": "Cannot delete more than 100 students at once",
    "any.required": "Student IDs are required",
  }),
  mode: Joi.string().valid("soft", "hard").required().messages({
    "any.only": "Mode must be either 'soft' or 'hard'",
    "any.required": "Delete mode is required",
  }),
});

module.exports = {
  createStudentSchema,
  updateStudentSchema,
  updateStudentStatusSchema,
  queryStudentSchema,
  bulkDeleteSchema,
};
