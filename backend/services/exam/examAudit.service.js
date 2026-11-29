"use strict";

const { createAuditLog } = require("../../middlewares/audit.middleware");
const logger = require("../../utils/logger");

// Examination events go to the one system Activity Log (module "Examination").
// The old per-exam audit collection is kept read-only for history and backups;
// nothing new is written to it.
const toAction = (a) => {
  if (/(_DELETED|_REMOVED)$/.test(a)) return "DELETE";
  if (/(_CREATED|_ADDED|_GENERATED)$/.test(a)) return "CREATE";
  if (/^MARKS_(LOCKED)$/.test(a)) return "LOCK";
  if (/(UNLOCKED|REOPENED)$/.test(a)) return "UNLOCK";
  return "UPDATE";
};

const label = (a) => a.toLowerCase().replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

/**
 * Record an examination event in the system Activity Log. Awaited by callers,
 * but a write failure is logged loudly rather than failing an applied change.
 */
const logExamAudit = async ({ exam, classId = null, action, user, req, reason = "", before = null, after = null }) => {
  try {
    if (!user?._id) return;
    await createAuditLog({
      user,
      action: toAction(action),
      module: "Examination",
      description: `${label(action)}${reason ? ` - ${String(reason).slice(0, 300)}` : ""}`,
      resourceId: exam || null,
      resourceType: "Exam",
      before,
      after: classId ? { ...(after || {}), classId: String(classId) } : after,
      req,
    });
  } catch (err) {
    logger.error(`[ExamAudit] FAILED to record ${action}: ${err.message}`);
  }
};

module.exports = { logExamAudit };
