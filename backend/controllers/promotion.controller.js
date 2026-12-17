"use strict";

const promotionService = require("../services/promotion.service");
const { sendResponse } = require("../utils/apiResponse");
const asyncHandler = require("../utils/asyncHandler");

const preview = asyncHandler(async (req, res) => {
  const { sourceClassId, sourceSessionId, targetClassId, targetSessionId, passOut } =
    req.body;

  if (passOut) {
    if (!sourceClassId || !sourceSessionId) {
      return sendResponse(res).badRequest({ message: "sourceClassId and sourceSessionId are required" });
    }
    const data = await promotionService.previewPassOut({ sourceClassId, sourceSessionId });
    return sendResponse(res).success({ message: "Preview ready", data });
  }

  if (
    !sourceClassId ||
    !sourceSessionId ||
    !targetClassId ||
    !targetSessionId
  ) {
    return sendResponse(res).badRequest({
      message:
        "All fields required: sourceClassId, sourceSessionId, targetClassId, targetSessionId",
    });
  }

  const data = await promotionService.preview({
    sourceClassId,
    sourceSessionId,
    targetClassId,
    targetSessionId,
  });

  return sendResponse(res).success({ message: "Preview ready", data });
});

const prepareSession = asyncHandler(async (req, res) => {
  const { sourceSessionId, targetSessionId } = req.body;
  if (!sourceSessionId || !targetSessionId) {
    return sendResponse(res).badRequest({ message: "sourceSessionId and targetSessionId are required" });
  }
  const data = await promotionService.prepareSession({ sourceSessionId, targetSessionId, user: req.user, req });
  return sendResponse(res).success({ message: "Classes ready", data });
});

const execute = asyncHandler(async (req, res) => {
  const {
    sourceClassId,
    sourceSessionId,
    targetClassId,
    targetSessionId,
    studentIds,
    passOut,
  } = req.body;

  if (passOut) {
    if (!sourceClassId || !sourceSessionId || !Array.isArray(studentIds) || studentIds.length === 0) {
      return sendResponse(res).badRequest({ message: "Source class, session and students are required" });
    }
    const out = await promotionService.executePassOut({ sourceClassId, sourceSessionId, studentIds, user: req.user, req });
    return sendResponse(res).success({ message: `${out.promoted} student(s) passed out`, data: out });
  }

  if (
    !sourceClassId ||
    !sourceSessionId ||
    !targetClassId ||
    !targetSessionId
  ) {
    return sendResponse(res).badRequest({ message: "All fields required" });
  }

  if (!studentIds || !Array.isArray(studentIds) || studentIds.length === 0) {
    return sendResponse(res).badRequest({ message: "No students selected" });
  }

  const data = await promotionService.execute({
    sourceClassId,
    sourceSessionId,
    targetClassId,
    targetSessionId,
    studentIds,
    user: req.user,
    req,
  });

  return sendResponse(res).success({
    message: `Promoted ${data.promoted} student(s) successfully`,
    data,
  });
});

module.exports = { preview, execute, prepareSession };
