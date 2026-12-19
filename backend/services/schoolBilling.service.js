"use strict";

const mongoose = require("mongoose");
const School = require("../models/School.model");
const SchoolPayment = require("../models/SchoolPayment.model");
const OwnerAuditLog = require("../models/OwnerAuditLog.model");
const logger = require("../utils/logger");

const fail = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const DAY = 24 * 60 * 60 * 1000;
const EXPIRING_DAYS = 30;
const MODES = ["cash", "upi", "bank", "cheque", "other"];

/** Validity as shown to the owner: none | active | expiring | expired, plus whole days left. */
const subscriptionStatus = (sub, now = new Date()) => {
  const expiry = sub?.expiryDate ? new Date(sub.expiryDate) : null;
  if (!expiry || Number.isNaN(expiry.getTime())) return { state: "none", daysLeft: null };
  // The expiry date is valid through the end of that day.
  const end = new Date(expiry);
  end.setHours(23, 59, 59, 999);
  const daysLeft = Math.ceil((end.getTime() - now.getTime()) / DAY);
  if (end.getTime() < now.getTime()) return { state: "expired", daysLeft: Math.min(daysLeft, 0) };
  return { state: daysLeft <= EXPIRING_DAYS ? "expiring" : "active", daysLeft };
};

const parseDate = (v, label, { required = false } = {}) => {
  if (v === undefined || v === null || v === "") {
    if (required) throw fail(`${label} is required`);
    return null;
  }
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) throw fail(`${label} is not a valid date`);
  return d;
};

const audit = async (actor, action, school, text) => {
  try {
    await OwnerAuditLog.create({ actor: actor._id, actorUsername: actor.username, action, target: school._id, targetUsername: text || school.name, details: `School ${school.code}` });
  } catch (err) {
    logger.error(`Failed to write owner audit log: ${err.message}`);
  }
};

class SchoolBillingService {
  async _school(id) {
    const s = await School.findById(id);
    if (!s) throw fail("School not found", 404);
    return s;
  }

  async getSubscription(id) {
    const s = await School.findById(id).select("subscription code name").lean();
    if (!s) throw fail("School not found", 404);
    return { ...this._publicSub(s.subscription), ...subscriptionStatus(s.subscription) };
  }

  _publicSub(sub) {
    return {
      plan: sub?.plan || "",
      startDate: sub?.startDate || null,
      expiryDate: sub?.expiryDate || null,
      enforce: !!sub?.enforce,
    };
  }

  async setSubscription(actor, id, body) {
    const school = await this._school(id);
    const startDate = parseDate(body.startDate, "Start date");
    const expiryDate = parseDate(body.expiryDate, "Expiry date");
    if (startDate && expiryDate && expiryDate < startDate) throw fail("Expiry date cannot be before the start date");
    if (body.enforce !== undefined && typeof body.enforce !== "boolean") throw fail("Block-after-expiry must be on or off");
    const plan = String(body.plan || "").trim().slice(0, 80);
    school.subscription = { plan, startDate, expiryDate, enforce: body.enforce === true };
    school.updatedBy = actor._id;
    await school.save();
    require("./tenant.service").clearCache();
    await audit(actor, "SCHOOL_VALIDITY_CHANGED", school, `${plan || "plan"}: ${expiryDate ? expiryDate.toISOString().slice(0, 10) : "no expiry"}${school.subscription.enforce ? " (blocks after expiry)" : ""}`);
    return { ...this._publicSub(school.subscription), ...subscriptionStatus(school.subscription) };
  }

  async _nextReceiptNo(date) {
    const year = new Date(date).getFullYear();
    const prefix = `RCP-${year}-`;
    const last = await SchoolPayment.findOne({ receiptNo: new RegExp(`^${prefix}\\d+$`) }).sort({ receiptNo: -1 }).select("receiptNo").lean();
    const n = last ? parseInt(last.receiptNo.slice(prefix.length), 10) + 1 : 1;
    return `${prefix}${String(n).padStart(4, "0")}`;
  }

  async listPayments(id) {
    const rows = await SchoolPayment.find({ school: id }).sort({ date: -1, createdAt: -1 }).lean();
    const live = rows.filter((r) => !r.voided);
    return {
      payments: rows,
      totals: { paid: live.reduce((a, r) => a + r.amount, 0), count: live.length, lastPaymentDate: live[0]?.date || null },
    };
  }

  async addPayment(actor, id, body) {
    const school = await this._school(id);
    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1e9) throw fail("Enter an amount greater than 0");
    const mode = String(body.mode || "cash").toLowerCase();
    if (!MODES.includes(mode)) throw fail("Choose a payment mode");
    const date = parseDate(body.date, "Payment date", { required: true });
    if (date.getTime() > Date.now() + DAY) throw fail("Payment date cannot be in the future");
    const periodFrom = parseDate(body.periodFrom, "Period from");
    const periodTo = parseDate(body.periodTo, "Period to");
    if (periodFrom && periodTo && periodTo < periodFrom) throw fail("Period end cannot be before its start");
    const extendTo = parseDate(body.extendValidityTo, "New validity date");

    let doc;
    for (let attempt = 0; attempt < 4 && !doc; attempt += 1) {
      try {
        doc = await SchoolPayment.create({
          school: school._id,
          receiptNo: await this._nextReceiptNo(date),
          date,
          amount: Math.round(amount * 100) / 100,
          mode,
          reference: String(body.reference || "").trim().slice(0, 80),
          periodFrom,
          periodTo,
          note: String(body.note || "").trim().slice(0, 300),
          createdBy: actor._id,
          createdByName: actor.username || "",
        });
      } catch (err) {
        if (err.code !== 11000 || attempt === 3) throw err; // two receipts at once: take the next number
      }
    }
    if (extendTo) {
      const sub = school.subscription || {};
      school.subscription = { plan: sub.plan || "", startDate: sub.startDate || null, expiryDate: extendTo, enforce: !!sub.enforce };
      school.updatedBy = actor._id;
      await school.save();
      require("./tenant.service").clearCache();
    }
    await audit(actor, "SCHOOL_PAYMENT_ADDED", school, `${doc.receiptNo}: ${doc.amount} (${doc.mode})`);
    return doc.toObject();
  }

  async voidPayment(actor, id, paymentId, body) {
    const school = await this._school(id);
    if (!mongoose.isValidObjectId(paymentId)) throw fail("Invalid payment");
    const reason = String(body.reason || "").trim();
    if (reason.length < 3) throw fail("Give a reason for voiding this payment");
    const doc = await SchoolPayment.findOne({ _id: paymentId, school: school._id });
    if (!doc) throw fail("Payment not found", 404);
    if (doc.voided) throw fail("This payment is already voided", 409);
    doc.voided = true;
    doc.voidReason = reason.slice(0, 200);
    doc.voidedAt = new Date();
    await doc.save();
    await audit(actor, "SCHOOL_PAYMENT_VOIDED", school, `${doc.receiptNo}: ${reason.slice(0, 80)}`);
    return doc.toObject();
  }
}

module.exports = new SchoolBillingService();
module.exports.subscriptionStatus = subscriptionStatus;
module.exports.EXPIRING_DAYS = EXPIRING_DAYS;
