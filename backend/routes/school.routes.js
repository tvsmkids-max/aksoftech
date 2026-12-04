"use strict";

const express = require("express");
const router = express.Router();
const { authenticate } = require("../middlewares/auth.middleware");
const asyncHandler = require("../utils/asyncHandler");
const { sendResponse } = require("../utils/apiResponse");
const schoolProfile = require("../services/schoolProfile.service");

router.use(authenticate);

/**
 * GET /school/profile — the signed-in user's own school: name, address, codes,
 * logo and principal signature (the images are the ones uploaded for that school).
 */
router.get(
  "/profile",
  asyncHandler(async (req, res) =>
    sendResponse(res).success({
      message: "OK",
      data: await schoolProfile.forRequest({ withSignature: true }),
    }),
  ),
);

module.exports = router;
