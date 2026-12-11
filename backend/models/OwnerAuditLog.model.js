"use strict";

const mongoose = require("mongoose");

// Security-sensitive changes to platform owner accounts. Separate from
// ActivityLog, which belongs to school users and is scoped per school.
const ownerAuditLogSchema = new mongoose.Schema(
  {
    actor: { type: mongoose.Schema.Types.ObjectId, required: true },
    actorUsername: { type: String, required: true },
    action: {
      type: String,
      required: true,
      enum: ["OWNER_CREATED", "OWNER_UPDATED", "OWNER_ACTIVATED", "OWNER_DEACTIVATED", "OWNER_PASSWORD_RESET", "OWNER_DELETED", "SCHOOL_USER_CREATED", "SCHOOL_USER_ACTIVATED", "SCHOOL_USER_DEACTIVATED", "SCHOOL_USER_PASSWORD_RESET", "SCHOOL_USER_DELETED", "SCHOOL_ARCHIVED", "SCHOOL_RESTORED"],
    },
    target: { type: mongoose.Schema.Types.ObjectId, required: true },
    targetUsername: { type: String, required: true },
    details: { type: String, default: "" },
    ipAddress: { type: String, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false },
);

// Never store passwords or hashes here; details is free text written by the service only.
module.exports = mongoose.model("OwnerAuditLog", ownerAuditLogSchema);
