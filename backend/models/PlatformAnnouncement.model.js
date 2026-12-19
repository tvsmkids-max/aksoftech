"use strict";

const mongoose = require("mongoose");

// A notice from the platform owner shown as a banner to school users.
const schema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    message: { type: String, required: true, trim: true, maxlength: 1000 },
    severity: { type: String, enum: ["info", "warning", "success"], default: "info" },
    // Empty = every school; otherwise only these schools.
    schools: [{ type: mongoose.Schema.Types.ObjectId, ref: "School" }],
    startsAt: { type: Date, default: Date.now },
    endsAt: { type: Date, default: null },
    active: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "Owner", default: null },
  },
  { timestamps: true, versionKey: false },
);

module.exports = mongoose.model("PlatformAnnouncement", schema);
