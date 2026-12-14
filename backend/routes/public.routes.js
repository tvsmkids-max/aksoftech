"use strict";

const express = require("express");
const rateLimit = require("express-rate-limit");
const asyncHandler = require("../utils/asyncHandler");
const { sendResponse } = require("../utils/apiResponse");
const demoRequestService = require("../services/demoRequest.service");

const router = express.Router();

// A few requests per hour from one address is plenty for a real school.
const demoLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 6,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many requests. Please try again later." },
});

router.post(
  "/demo-requests",
  demoLimiter,
  asyncHandler(async (req, res) => {
    // Hidden field: real people leave it empty. Bots fill it. Pretend success, store nothing.
    if (req.body && req.body.companyWebsite) {
      return sendResponse(res).success({ message: "Thank you. We will contact you soon." });
    }
    try {
      await demoRequestService.create(req.body || {}, req.ip);
    } catch (err) {
      if (err.statusCode === 400) return sendResponse(res).badRequest({ message: err.message });
      throw err;
    }
    return sendResponse(res).success({ message: "Thank you. We will contact you soon." });
  }),
);

module.exports = router;
