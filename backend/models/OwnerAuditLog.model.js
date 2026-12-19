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
      enum: ["OWNER_CREATED", "OWNER_UPDATED", "OWNER_ACTIVATED", "OWNER_DEACTIVATED", "OWNER_PASSWORD_RESET", "OWNER_DELETED", "SCHOOL_USER_CREATED", "SCHOOL_USER_ACTIVATED", "SCHOOL_USER_DEACTIVATED", "SCHOOL_USER_PASSWORD_RESET", "SCHOOL_USER_DELETED", "SCHOOL_ARCHIVED", "SCHOOL_RESTORED", "SCHOOL_FEATURES_CHANGED", "SCHOOL_SUSPENDED", "SCHOOL_ACTIVATED", "SCHOOL_VALIDITY_CHANGED", "SCHOOL_PAYMENT_ADDED", "SCHOOL_PAYMENT_VOIDED", "SCHOOL_BACKUP_DOWNLOADED", "SCHOOL_DATA_RESTORED", "SYSTEM_BACKUP_DOWNLOADED", "ANNOUNCEMENT_SAVED", "ANNOUNCEMENT_DELETED"],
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
