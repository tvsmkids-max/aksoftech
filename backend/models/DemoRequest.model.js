"use strict";

const mongoose = require("mongoose");

// A school asking for a demo or a price from the public Pricing page.
// Platform-level record (not tied to any school), read only in the owner panel.
const demoRequestSchema = new mongoose.Schema(
  {
    schoolName: { type: String, required: true, trim: true, maxlength: 120 },
    contactName: { type: String, required: true, trim: true, maxlength: 80 },
    phone: { type: String, required: true, trim: true, maxlength: 20 },
    email: { type: String, trim: true, lowercase: true, maxlength: 120, default: "" },
    city: { type: String, trim: true, maxlength: 80, default: "" },
    studentRange: {
      type: String,
      enum: ["", "under-300", "300-800", "800-1500", "over-1500"],
      default: "",
    },
    plan: { type: String, enum: ["", "starter", "standard", "premium", "not-sure"], default: "" },
    message: { type: String, trim: true, maxlength: 1000, default: "" },
    status: { type: String, enum: ["new", "contacted", "done"], default: "new", index: true },
    ip: { type: String, default: null },
  },
  { timestamps: true, versionKey: false },
);

demoRequestSchema.index({ createdAt: -1 });

module.exports = mongoose.model("DemoRequest", demoRequestSchema);
