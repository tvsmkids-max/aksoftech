"use strict";

const mongoose = require("mongoose");
const tenantScope = require("./plugins/tenantScope");

// A circular / notice written by the school admin and shown to teachers.
const noticeSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, minlength: 2, maxlength: 150 },
    message: { type: String, required: true, trim: true, maxlength: 2000 },
    // Last day the notice is shown (inclusive). null = until the admin removes it.
    expiresOn: { type: Date, default: null },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    createdByName: { type: String, default: "" },
  },
  { timestamps: true, versionKey: false },
);

noticeSchema.index({ isActive: 1, expiresOn: 1, createdAt: -1 });
noticeSchema.plugin(tenantScope);

module.exports = mongoose.model("Notice", noticeSchema);
