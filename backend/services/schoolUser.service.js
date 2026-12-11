"use strict";

// Owner-side management of a school's login accounts (admins and class logins).
// Runs outside any school context, so every query names the school explicitly.

const mongoose = require("mongoose");
const School = require("../models/School.model");
const User = require("../models/User.model");
const Attendance = require("../models/Attendance.model");
const Teacher = require("../models/Teacher.model");
const Class = require("../models/Class.model");
const OwnerAuditLog = require("../models/OwnerAuditLog.model");
const tenancy = require("../config/tenancy");
const logger = require("../utils/logger");
const tenantService = require("./tenant.service");
const { hashPassword, validatePasswordStrength } = require("../utils/passwordHelper");

const fail = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const cleanName = (v) => String(v ?? "").trim();

const publicUser = (u) => ({
  _id: u._id,
  name: u.name,
  role: u.role,
  isActive: u.isActive,
  lastLogin: u.lastLogin,
  createdAt: u.createdAt,
  linkedClass: u.linkedClass
    ? { _id: u.linkedClass._id || u.linkedClass, name: u.linkedClass.name, section: u.linkedClass.section }
    : null,
});

class SchoolUserService {
  async _school(schoolId) {
    if (!mongoose.isValidObjectId(schoolId)) throw fail("Invalid school", 400);
    const school = await School.findById(schoolId).lean();
    if (!school) throw fail("School not found", 404);
    return school;
  }

  // Existing (untagged) accounts belong to the default school until the backfill has run.
  _inSchool(school) {
    const legacy = school.code === tenancy.defaultSchoolCode() && !tenancy.strict();
    return legacy ? { $or: [{ school: school._id }, { school: null }, { school: { $exists: false } }] } : { school: school._id };
  }

  async _user(school, userId) {
    if (!mongoose.isValidObjectId(userId)) throw fail("Invalid user", 400);
    const user = await User.findOne({ _id: userId, ...this._inSchool(school) });
    if (!user) throw fail("User not found in this school", 404);
    return user;
  }

  async _audit(actor, action, school, targetName, ip) {
    try {
      await OwnerAuditLog.create({
        actor: actor._id,
        actorUsername: actor.username,
        action,
        target: school._id,
        targetUsername: targetName,
        details: `School ${school.code}`,
        ipAddress: ip || null,
      });
    } catch (err) {
      logger.error(`Failed to write owner audit log: ${err.message}`);
    }
  }

  async list(schoolId) {
    const school = await this._school(schoolId);
    const rows = await User.find(this._inSchool(school))
      .select("name role linkedClass isActive lastLogin createdAt")
      .populate({ path: "linkedClass", select: "name section" })
      .sort({ role: 1, name: 1 })
      .lean();
    return rows.map(publicUser);
  }

  // Create a school admin. Class logins are made by the school itself when it adds a class.
  async createAdmin(actor, schoolId, body, ip) {
    const school = await this._school(schoolId);
    return this._createAdmin(actor, school, body, ip);
  }

  async _createAdmin(actor, school, body, ip) {
    const name = cleanName(body.name);
    if (name.length < 2 || name.length > 100) throw fail("Name must be 2–100 characters");
    const strength = validatePasswordStrength(String(body.password || ""));
    if (!strength.isValid) throw fail(strength.errors.join(". "));
    const clash = await User.exists({ ...this._inSchool(school), role: "admin", name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") });
    if (clash) throw fail("An admin with this name already exists in this school", 409);
    const user = await User.create({
      name,
      role: "admin",
      password: await hashPassword(String(body.password)),
      school: school._id,
      passwordChangedAt: new Date(),
    });
    tenantService.clearCache();
    await this._audit(actor, "SCHOOL_USER_CREATED", school, `admin: ${name}`, ip);
    return publicUser(user);
  }

  async setActive(actor, schoolId, userId, isActive, ip) {
    const school = await this._school(schoolId);
    const user = await this._user(school, userId);
    if (!isActive) await this._assertNotLastAdmin(school, user);
    await User.updateOne(
      { _id: user._id },
      { $set: { isActive: !!isActive, ...(isActive ? {} : { refreshTokens: [] }) } },
      { runValidators: false },
    );
    await this._audit(actor, isActive ? "SCHOOL_USER_ACTIVATED" : "SCHOOL_USER_DEACTIVATED", school, `${user.role}: ${user.name}`, ip);
    return { _id: user._id, isActive: !!isActive };
  }

  async resetPassword(actor, schoolId, userId, body, ip) {
    const school = await this._school(schoolId);
    const user = await this._user(school, userId);
    const pw = String(body.password || "");
    if (user.role === "class") {
      if (!/^\d{5}$/.test(pw)) throw fail("Class PIN must be exactly 5 digits (0-9)");
    } else {
      const strength = validatePasswordStrength(pw);
      if (!strength.isValid) throw fail(strength.errors.join(". "));
    }
    await User.updateOne(
      { _id: user._id },
      { $set: { password: await hashPassword(pw), passwordChangedAt: new Date(), refreshTokens: [], loginAttempts: 0, lockUntil: null } },
      { runValidators: false },
    );
    await this._audit(actor, "SCHOOL_USER_PASSWORD_RESET", school, `${user.role}: ${user.name}`, ip);
    return { _id: user._id };
  }

  async remove(actor, schoolId, userId, body, ip) {
    const school = await this._school(schoolId);
    const user = await this._user(school, userId);
    if (String(body.confirmName || "").trim() !== user.name) throw fail("Type the account name to confirm deletion", 400);
    await this._assertNotLastAdmin(school, user);

    // Keep who marked/edited attendance, then detach the account (attendance itself is never deleted).
    await Attendance.updateMany({ markedBy: user._id }, { $set: { markedByName: user.name } });
    await Attendance.updateMany({ editedBy: user._id }, { $set: { editedByName: user.name } });
    const teacher = await Teacher.findOne({ user: user._id });
    if (teacher) {
      await Class.updateMany(
        { $or: [{ classTeacher: teacher._id }, { assignedTeachers: teacher._id }] },
        { $pull: { assignedTeachers: teacher._id }, $unset: { classTeacher: "" } },
      );
      await Teacher.deleteOne({ _id: teacher._id });
    }
    await User.deleteOne({ _id: user._id });
    await this._audit(actor, "SCHOOL_USER_DELETED", school, `${user.role}: ${user.name}`, ip);
    return { _id: user._id };
  }

  async _assertNotLastAdmin(school, user) {
    if (user.role !== "admin" || !user.isActive) return;
    const others = await User.countDocuments({ ...this._inSchool(school), role: "admin", isActive: true, _id: { $ne: user._id } });
    if (others === 0) throw fail("This is the school's last active admin. Create another admin first.", 409);
  }
}

module.exports = new SchoolUserService();
