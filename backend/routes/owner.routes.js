"use strict";

const express = require("express");
const schoolUserService = require("../services/schoolUser.service");
const router = express.Router();
const asyncHandler = require("../utils/asyncHandler");
const { sendResponse } = require("../utils/apiResponse");
const { authenticateOwner } = require("../middlewares/ownerAuth.middleware");
const ownerService = require("../services/owner.service");
const platformService = require("../services/platform.service");
const demoRequestService = require("../services/demoRequest.service");
const schoolService = require("../services/school.service");
const billingService = require("../services/schoolBilling.service");
const ownerStatsService = require("../services/ownerStats.service");
const ownerBackupService = require("../services/ownerBackup.service");
const announcementService = require("../services/announcement.service");
const mongoose = require("mongoose");

const okId = (req, res, next) =>
  mongoose.isValidObjectId(req.params.id) ? next() : sendResponse(res).badRequest({ message: "Invalid id" });

router.post(
  "/login",
  asyncHandler(async (req, res) => {
    const data = await ownerService.login(req.body || {});
    return sendResponse(res).success({ message: "Login successful", data });
  }),
);

// Public: active owners for the AKSOFTECH code on the unified login page.
router.get(
  "/login-options",
  asyncHandler(async (req, res) => {
    const code = typeof req.query.code === "string" ? req.query.code : "";
    try {
      return sendResponse(res).success({ message: "OK", data: await ownerService.loginOptions(code) });
    } catch (err) {
      return sendResponse(res).error({ message: err.message, statusCode: err.statusCode || 404 });
    }
  }),
);

router.use(authenticateOwner);

router.get("/me", (req, res) =>
  sendResponse(res).success({ message: "OK", data: ownerService.publicOwner(req.owner) }),
);

router.post(
  "/change-password",
  asyncHandler(async (req, res) => {
    const token = await ownerService.changePassword(req.owner._id, req.body || {});
    return sendResponse(res).success({ message: "Password changed", data: { token } });
  }),
);

// ── Demo requests from the public Pricing page ──
router.get(
  "/demo-requests",
  asyncHandler(async (req, res) =>
    sendResponse(res).success({ message: "OK", data: await demoRequestService.list(req.query) }),
  ),
);
router.patch(
  "/demo-requests/:id",
  okId,
  asyncHandler(async (req, res) => {
    try {
      const data = await demoRequestService.setStatus(req.params.id, req.body?.status);
      return sendResponse(res).success({ message: "Updated", data });
    } catch (err) {
      if (err.statusCode === 400) return sendResponse(res).badRequest({ message: err.message });
      if (err.statusCode === 404) return sendResponse(res).notFound({ message: err.message });
      throw err;
    }
  }),
);

// ── Owner accounts (any signed-in owner may manage owners) ──
const clientIp = (req) => req.ip || req.socket?.remoteAddress || null;
router.get(
  "/accounts",
  asyncHandler(async (req, res) =>
    sendResponse(res).success({ message: "OK", data: await ownerService.list() }),
  ),
);
router.post(
  "/accounts",
  asyncHandler(async (req, res) =>
    sendResponse(res).created({ message: "Owner created", data: await ownerService.create(req.owner, req.body || {}, clientIp(req)) }),
  ),
);
router.put(
  "/accounts/:id",
  okId,
  asyncHandler(async (req, res) =>
    sendResponse(res).success({ message: "Owner updated", data: await ownerService.update(req.owner, req.params.id, req.body || {}, clientIp(req)) }),
  ),
);
router.post(
  "/accounts/:id/reset-password",
  okId,
  asyncHandler(async (req, res) =>
    sendResponse(res).success({ message: "Password reset. The owner has been signed out.", data: await ownerService.resetPassword(req.owner, req.params.id, req.body || {}, clientIp(req)) }),
  ),
);
router.delete(
  "/accounts/:id",
  okId,
  asyncHandler(async (req, res) =>
    sendResponse(res).success({ message: "Owner deleted", data: await ownerService.remove(req.owner, req.params.id, req.body || {}, clientIp(req)) }),
  ),
);

router.get(
  "/platform",
  asyncHandler(async (req, res) =>
    sendResponse(res).success({ message: "OK", data: await platformService.getPublic() }),
  ),
);
router.put(
  "/platform",
  asyncHandler(async (req, res) =>
    sendResponse(res).success({ message: "Saved", data: await platformService.update(req.owner._id, req.body || {}) }),
  ),
);

router.get(
  "/schools",
  asyncHandler(async (req, res) =>
    sendResponse(res).success({ message: "OK", data: await schoolService.list({ q: req.query.q }) }),
  ),
);
router.post(
  "/schools",
  asyncHandler(async (req, res) =>
    sendResponse(res).created({ message: "School created", data: await schoolService.create(req.owner._id, req.body || {}, req.owner) }),
  ),
);
router.get(
  "/schools/:id",
  okId,
  asyncHandler(async (req, res) =>
    sendResponse(res).success({ message: "OK", data: await schoolService.get(req.params.id) }),
  ),
);
router.put(
  "/schools/:id",
  okId,
  asyncHandler(async (req, res) =>
    sendResponse(res).success({ message: "Saved", data: await schoolService.update(req.owner._id, req.params.id, req.body || {}) }),
  ),
);
router.get(
  "/schools/:id/users",
  okId,
  asyncHandler(async (req, res) =>
    sendResponse(res).success({ message: "OK", data: await schoolUserService.list(req.params.id) }),
  ),
);
router.post(
  "/schools/:id/users",
  okId,
  asyncHandler(async (req, res) =>
    sendResponse(res).created({ message: "Admin account created", data: await schoolUserService.createAdmin(req.owner, req.params.id, req.body || {}, clientIp(req)) }),
  ),
);
router.patch(
  "/schools/:id/users/:uid/status",
  okId,
  asyncHandler(async (req, res) =>
    sendResponse(res).success({ message: "Account updated", data: await schoolUserService.setActive(req.owner, req.params.id, req.params.uid, (req.body || {}).isActive === true, clientIp(req)) }),
  ),
);
router.post(
  "/schools/:id/users/:uid/reset-password",
  okId,
  asyncHandler(async (req, res) =>
    sendResponse(res).success({ message: "Password reset. The user has been signed out.", data: await schoolUserService.resetPassword(req.owner, req.params.id, req.params.uid, req.body || {}, clientIp(req)) }),
  ),
);
router.delete(
  "/schools/:id/users/:uid",
  okId,
  asyncHandler(async (req, res) =>
    sendResponse(res).success({ message: "Account deleted", data: await schoolUserService.remove(req.owner, req.params.id, req.params.uid, req.body || {}, clientIp(req)) }),
  ),
);
router.patch(
  "/schools/:id/features",
  okId,
  asyncHandler(async (req, res) =>
    sendResponse(res).success({ message: "Saved", data: await schoolService.setFeatures(req.owner._id, req.params.id, req.body || {}, req.owner) }),
  ),
);
router.patch(
  "/schools/:id/status",
  okId,
  asyncHandler(async (req, res) =>
    sendResponse(res).success({ message: "Status updated", data: await schoolService.setStatus(req.owner._id, req.params.id, (req.body || {}).status, req.owner) }),
  ),
);

// ── Overview, activity ──
router.get(
  "/stats",
  asyncHandler(async (req, res) => sendResponse(res).success({ message: "OK", data: await ownerStatsService.overview() })),
);
router.get(
  "/activity",
  asyncHandler(async (req, res) => {
    const schoolId = mongoose.isValidObjectId(req.query.school) ? req.query.school : undefined;
    return sendResponse(res).success({ message: "OK", data: await ownerStatsService.activity({ schoolId, limit: req.query.limit }) });
  }),
);

// ── Plan, validity and payments of a school ──
router.get(
  "/schools/:id/subscription",
  okId,
  asyncHandler(async (req, res) => sendResponse(res).success({ message: "OK", data: await billingService.getSubscription(req.params.id) })),
);
router.put(
  "/schools/:id/subscription",
  okId,
  asyncHandler(async (req, res) => sendResponse(res).success({ message: "Validity saved", data: await billingService.setSubscription(req.owner, req.params.id, req.body || {}) })),
);
router.get(
  "/schools/:id/payments",
  okId,
  asyncHandler(async (req, res) => sendResponse(res).success({ message: "OK", data: await billingService.listPayments(req.params.id) })),
);
router.post(
  "/schools/:id/payments",
  okId,
  asyncHandler(async (req, res) => sendResponse(res).created({ message: "Payment recorded", data: await billingService.addPayment(req.owner, req.params.id, req.body || {}) })),
);
router.post(
  "/schools/:id/payments/:pid/void",
  okId,
  asyncHandler(async (req, res) => sendResponse(res).success({ message: "Payment voided", data: await billingService.voidPayment(req.owner, req.params.id, req.params.pid, req.body || {}) })),
);

// ── Backups: one school, or the whole platform ──
const streamFile = async (res, filename, run) => {
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.setHeader("Access-Control-Expose-Headers", "Content-Disposition");
  const write = (text) => (res.write(text) ? undefined : new Promise((resolve) => res.once("drain", resolve)));
  try {
    await run(write);
    return res.end();
  } catch (error) {
    return res.destroy(error); // never leave a half-written file that looks complete
  }
};
router.get(
  "/schools/:id/backup-stats",
  okId,
  asyncHandler(async (req, res) => sendResponse(res).success({ message: "OK", data: await ownerBackupService.stats(req.params.id) })),
);
router.get(
  "/schools/:id/backup",
  okId,
  asyncHandler(async (req, res) => {
    const school = await schoolService.get(req.params.id);
    await ownerBackupService.inSchool(school, async () => {}); // refuse (with a message) before the download starts
    return streamFile(res, ownerBackupService.filenameFor(school), (write) => ownerBackupService.streamSchool(req.owner, req.params.id, write));
  }),
);
router.post(
  "/schools/:id/backup-validate",
  okId,
  asyncHandler(async (req, res) => {
    if (!req.body?.backup) return sendResponse(res).badRequest({ message: "Backup data is required" });
    return sendResponse(res).success({ message: "Backup is valid", data: await ownerBackupService.validate(req.params.id, req.body.backup) });
  }),
);
router.post(
  "/schools/:id/restore",
  okId,
  asyncHandler(async (req, res) => {
    const result = await ownerBackupService.restore(req.owner, req.params.id, req.body || {});
    return sendResponse(res).success({ message: `Restore complete: ${result.totalInserted} added, ${result.totalReplaced} repaired, ${result.totalSkipped} already present`, data: result });
  }),
);
router.get(
  "/system/backup",
  asyncHandler(async (req, res) => {
    const day = new Date().toISOString().slice(0, 16).replace("T", "_").replace(":", "-");
    return streamFile(res, `system-backup_${day}.json`, (write) => ownerBackupService.streamSystem(req.owner, write));
  }),
);
router.post(
  "/system/restore-platform",
  asyncHandler(async (req, res) => sendResponse(res).success({ message: "Platform records restored", data: await ownerBackupService.restorePlatform(req.owner, req.body || {}) })),
);

// ── Announcements to schools ──
router.get(
  "/announcements",
  asyncHandler(async (req, res) => sendResponse(res).success({ message: "OK", data: await announcementService.list() })),
);
router.post(
  "/announcements",
  asyncHandler(async (req, res) => sendResponse(res).created({ message: "Announcement saved", data: await announcementService.create(req.owner, req.body || {}) })),
);
router.put(
  "/announcements/:id",
  okId,
  asyncHandler(async (req, res) => sendResponse(res).success({ message: "Announcement saved", data: await announcementService.update(req.owner, req.params.id, req.body || {}) })),
);
router.delete(
  "/announcements/:id",
  okId,
  asyncHandler(async (req, res) => sendResponse(res).success({ message: "Announcement deleted", data: await announcementService.remove(req.owner, req.params.id) })),
);

module.exports = router;
