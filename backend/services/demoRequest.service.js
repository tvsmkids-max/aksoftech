"use strict";

const DemoRequest = require("../models/DemoRequest.model");
const { sendMail } = require("../utils/mailer");

const RANGES = ["under-300", "300-800", "800-1500", "over-1500"];
const PLANS = ["starter", "standard", "premium", "not-sure"];

const clean = (v, max) =>
  String(v ?? "")
    .replace(/[\u0000-\u001f\u007f<>]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.statusCode = 400;
  }
}

// Pure: validates and cleans the public form. Throws ValidationError with a readable message.
const sanitizeDemoRequest = (body = {}) => {
  const schoolName = clean(body.schoolName, 120);
  const contactName = clean(body.contactName, 80);
  const phone = clean(body.phone, 20);
  const email = clean(body.email, 120).toLowerCase();
  const digits = phone.replace(/\D/g, "");

  if (schoolName.length < 2) throw new ValidationError("Please enter the school name");
  if (contactName.length < 2) throw new ValidationError("Please enter your name");
  if (digits.length < 10 || digits.length > 15 || !/^[0-9+\-\s()]+$/.test(phone)) {
    throw new ValidationError("Please enter a valid phone number");
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    throw new ValidationError("Please enter a valid email address");
  }

  return {
    schoolName,
    contactName,
    phone,
    email,
    city: clean(body.city, 80),
    studentRange: RANGES.includes(body.studentRange) ? body.studentRange : "",
    plan: PLANS.includes(body.plan) ? body.plan : "",
    message: clean(body.message, 1000),
  };
};

const create = async (body, ip) => {
  const data = sanitizeDemoRequest(body);
  const doc = await DemoRequest.create({ ...data, ip: ip || null });

  // Email me (optional, never blocks or fails the request).
  const to = process.env.DEMO_NOTIFY_EMAIL;
  if (to) {
    sendMail({
      to,
      subject: `New demo request: ${data.schoolName}`,
      text: [
        `School: ${data.schoolName}`,
        `Contact: ${data.contactName}`,
        `Phone: ${data.phone}`,
        data.email && `Email: ${data.email}`,
        data.city && `City: ${data.city}`,
        data.studentRange && `Students: ${data.studentRange}`,
        data.plan && `Plan: ${data.plan}`,
        data.message && `\n${data.message}`,
      ]
        .filter(Boolean)
        .join("\n"),
    });
  }
  return { id: doc._id };
};

const list = async ({ status, page = 1, limit = 50 } = {}) => {
  const filter = ["new", "contacted", "done"].includes(status) ? { status } : {};
  const p = Math.max(1, parseInt(page, 10) || 1);
  const l = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));
  const [items, total, newCount] = await Promise.all([
    DemoRequest.find(filter).sort({ createdAt: -1 }).skip((p - 1) * l).limit(l).select("-ip").lean(),
    DemoRequest.countDocuments(filter),
    DemoRequest.countDocuments({ status: "new" }),
  ]);
  return { items, total, newCount, page: p, limit: l };
};

const setStatus = async (id, status) => {
  if (!["new", "contacted", "done"].includes(status)) throw new ValidationError("Invalid status");
  const doc = await DemoRequest.findByIdAndUpdate(id, { status }, { new: true }).select("-ip").lean();
  if (!doc) {
    const e = new Error("Request not found");
    e.statusCode = 404;
    throw e;
  }
  return doc;
};

module.exports = { sanitizeDemoRequest, create, list, setStatus, ValidationError };
