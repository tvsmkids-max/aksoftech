"use strict";

const express = require("express");
const Joi = require("joi");
const mongoose = require("mongoose");
const Notice = require("../models/Notice.model");
const { authenticate } = require("../middlewares/auth.middleware");
const { adminOnly, adminOrTeacher } = require("../middlewares/rbac.middleware");
const { validateBody } = require("../middlewares/validate.middleware");
const asyncHandler = require("../utils/asyncHandler");
const { sendResponse } = require("../utils/apiResponse");

const router = express.Router();
router.use(authenticate);

const bodySchema = Joi.object({
  title: Joi.string().trim().min(2).max(150).required(),
  message: Joi.string().trim().min(1).max(2000).required(),
  expiresOn: Joi.date().iso().allow(null, ""),
  isActive: Joi.boolean(),
});

// A chosen end date counts for the whole day.
const endOfDay = (v) => (v ? new Date(`${new Date(v).toISOString().slice(0, 10)}T23:59:59.999Z`) : null);

const okId = (req, res, next) =>
  mongoose.isValidObjectId(req.params.id) ? next() : sendResponse(res).badRequest({ message: "Invalid id" });

// Teachers (and admin) see only live notices.
router.get(
  "/active",
  adminOrTeacher,
  asyncHandler(async (req, res) => {
    const now = new Date();
    const data = await Notice.find({
      isActive: true,
      $or: [{ expiresOn: null }, { expiresOn: { $gte: now } }],
    })
      .sort({ createdAt: -1 })
      .limit(20)
      .select("title message expiresOn createdAt updatedAt")
      .lean();
    return sendResponse(res).success({ message: "Notices fetched", data });
  }),
);

router.get(
  "/",
  adminOnly,
  asyncHandler(async (req, res) => {
    const data = await Notice.find({}).sort({ createdAt: -1 }).limit(200).lean();
    return sendResponse(res).success({ message: "Notices fetched", data });
  }),
);

router.post(
  "/",
  adminOnly,
  validateBody(bodySchema),
  asyncHandler(async (req, res) => {
    const { title, message, expiresOn, isActive } = req.body;
    const doc = await Notice.create({
      title,
      message,
      expiresOn: endOfDay(expiresOn),
      isActive: isActive !== false,
      createdBy: req.user._id,
      createdByName: req.user.name,
    });
    return sendResponse(res).created({ message: "Notice published", data: doc });
  }),
);

router.put(
  "/:id",
  adminOnly,
  okId,
  validateBody(bodySchema),
  asyncHandler(async (req, res) => {
    const { title, message, expiresOn, isActive } = req.body;
    const doc = await Notice.findByIdAndUpdate(
      req.params.id,
      { $set: { title, message, expiresOn: endOfDay(expiresOn), ...(isActive !== undefined && { isActive }) } },
      { new: true },
    );
    if (!doc) return sendResponse(res).notFound({ message: "Notice not found" });
    return sendResponse(res).success({ message: "Notice updated", data: doc });
  }),
);

router.delete(
  "/:id",
  adminOnly,
  okId,
  asyncHandler(async (req, res) => {
    const doc = await Notice.findByIdAndDelete(req.params.id);
    if (!doc) return sendResponse(res).notFound({ message: "Notice not found" });
    return sendResponse(res).success({ message: "Notice deleted" });
  }),
);

module.exports = router;
