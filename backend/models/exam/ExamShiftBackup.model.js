"use strict";

const mongoose = require("mongoose");
const tenantScope = require("../plugins/tenantScope");

// A copy of a student's exam data taken just before a class shift moves it. Nothing here is
// ever changed or removed by the app; it exists so a shift can always be checked or undone.
const schema = new mongoose.Schema(
  {
    student: { type: mongoose.Schema.Types.ObjectId, ref: "Student", required: true, index: true },
    session: { type: mongoose.Schema.Types.ObjectId, ref: "AcademicSession", default: null },
    fromClass: { type: mongoose.Schema.Types.ObjectId, ref: "Class", required: true },
    toClass: { type: mongoose.Schema.Types.ObjectId, ref: "Class", required: true },
    fromLabel: { type: String, default: "" },
    toLabel: { type: String, default: "" },
    rollNumbers: { type: [mongoose.Schema.Types.Mixed], default: [] },
    marks: { type: [mongoose.Schema.Types.Mixed], default: [] },
    results: { type: [mongoose.Schema.Types.Mixed], default: [] },
    reportCardMeta: { type: [mongoose.Schema.Types.Mixed], default: [] },
    shiftedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true, versionKey: false },
);
schema.index({ student: 1, createdAt: -1 });

schema.plugin(tenantScope);

module.exports = mongoose.model("ExamShiftBackup", schema);
