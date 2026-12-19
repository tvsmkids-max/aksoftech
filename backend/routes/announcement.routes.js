"use strict";

const express = require("express");
const router = express.Router();
const asyncHandler = require("../utils/asyncHandler");
const { sendResponse } = require("../utils/apiResponse");
const { authenticate } = require("../middlewares/auth.middleware");
const tenantService = require("../services/tenant.service");
const announcementService = require("../services/announcement.service");

// Notices from the platform owner that apply to the signed-in user's school.
router.get(
  "/",
  authenticate,
  asyncHandler(async (req, res) => {
    let rows = [];
    try {
      const { school } = await tenantService.resolveForUser(req.user);
      rows = await announcementService.forSchool(school._id);
    } catch {
      rows = []; // a banner must never break the app
    }
    return sendResponse(res).success({ message: "OK", data: rows });
  }),
);

module.exports = router;
