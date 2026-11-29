"use strict";

const mongoose = require("mongoose");
const tenantScope = require("../plugins/tenantScope");

// School-wide subject list: classes pick from this instead of typing names.
const examSubjectSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    nameKey: { type: String, required: true },
    displayOrder: { type: Number, default: 0 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);

examSubjectSchema.index({ nameKey: 1, school: 1 }, { unique: true });

// Every record belongs to one school; queries are limited to the active school.
examSubjectSchema.plugin(tenantScope);

module.exports = mongoose.model("ExamSubject", examSubjectSchema);
