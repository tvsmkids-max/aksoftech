"use strict";

const mongoose = require("mongoose");
const PlatformAnnouncement = require("../models/PlatformAnnouncement.model");
const OwnerAuditLog = require("../models/OwnerAuditLog.model");
const logger = require("../utils/logger");

const fail = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const SEVERITIES = ["info", "warning", "success"];

const audit = async (owner, action, doc) => {
  try {
    await OwnerAuditLog.create({ actor: owner._id, actorUsername: owner.username, action, target: doc._id, targetUsername: doc.title, details: doc.schools?.length ? `${doc.schools.length} school(s)` : "All schools" });
  } catch (err) {
    logger.error(`Failed to write owner audit log: ${err.message}`);
  }
};

const dateOrNull = (v, label) => {
  if (v === undefined || v === null || v === "") return null;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) throw fail(`${label} is not a valid date`);
  return d;
};

class AnnouncementService {
  list() {
    return PlatformAnnouncement.find({}).sort({ createdAt: -1 }).lean();
  }

  _fields(body) {
    const title = String(body.title || "").trim();
    const message = String(body.message || "").trim();
    if (!title) throw fail("Enter a title");
    if (!message) throw fail("Enter the message");
    const severity = SEVERITIES.includes(body.severity) ? body.severity : "info";
    const schools = Array.isArray(body.schools) ? body.schools.filter((id) => mongoose.isValidObjectId(id)) : [];
    const startsAt = dateOrNull(body.startsAt, "Start") || new Date();
    const endsAt = dateOrNull(body.endsAt, "End");
    if (endsAt && endsAt < startsAt) throw fail("The end date cannot be before the start");
    return { title: title.slice(0, 120), message: message.slice(0, 1000), severity, schools, startsAt, endsAt, active: body.active !== false };
  }

  async create(owner, body) {
    const doc = await PlatformAnnouncement.create({ ...this._fields(body), createdBy: owner._id });
    await audit(owner, "ANNOUNCEMENT_SAVED", doc);
    return doc.toObject();
  }

  async update(owner, id, body) {
    const doc = await PlatformAnnouncement.findByIdAndUpdate(id, { $set: this._fields(body) }, { new: true });
    if (!doc) throw fail("Announcement not found", 404);
    await audit(owner, "ANNOUNCEMENT_SAVED", doc);
    return doc.toObject();
  }

  async remove(owner, id) {
    const doc = await PlatformAnnouncement.findByIdAndDelete(id);
    if (!doc) throw fail("Announcement not found", 404);
    await audit(owner, "ANNOUNCEMENT_DELETED", doc);
    return { _id: doc._id };
  }

  /** What a school's users see right now. */
  async forSchool(schoolId, now = new Date()) {
    const rows = await PlatformAnnouncement.find({
      active: true,
      startsAt: { $lte: now },
      $and: [{ $or: [{ endsAt: null }, { endsAt: { $gte: now } }] }, { $or: [{ schools: { $size: 0 } }, { schools: schoolId }] }],
    })
      .sort({ createdAt: -1 })
      .limit(5)
      .select("title message severity createdAt")
      .lean();
    return rows;
  }
}

module.exports = new AnnouncementService();
