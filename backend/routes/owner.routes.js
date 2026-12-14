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

module.exports = router;
