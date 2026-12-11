"use strict";

const Owner = require("../models/Owner.model");
const OwnerAuditLog = require("../models/OwnerAuditLog.model");
const logger = require("../utils/logger");
const { isOwnerCode } = require("../constants/ownerOrg");
const { comparePassword, hashPassword, validatePasswordStrength } = require("../utils/passwordHelper");
const { signOwnerToken } = require("../utils/ownerJwt");

const MAX_ATTEMPTS = 5;
const LOCK_MS = 15 * 60 * 1000;
const fail = (message, statusCode) => Object.assign(new Error(message), { statusCode });
const GENERIC = "Invalid username or password";

const publicOwner = (o) => ({ _id: o._id, name: o.name, username: o.username, lastLogin: o.lastLogin });
// What the management screen may see. Never a password, hash, lock or attempt counter.
const managedOwner = (o) => ({
  _id: o._id,
  name: o.name,
  username: o.username,
  isActive: o.isActive,
  lastLogin: o.lastLogin,
  createdAt: o.createdAt,
});

const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,59}$/;
const normUsername = (v) => String(v ?? "").trim().toLowerCase();
const cleanName = (v) => String(v ?? "").trim();
const checkName = (name) => {
  if (name.length < 2 || name.length > 100) throw fail("Name must be 2–100 characters", 400);
};
const checkUsername = (u) => {
  if (!USERNAME_RE.test(u)) throw fail("Username must be 3–60 letters, digits, dot, dash or underscore", 400);
};
const checkPassword = (pw) => {
  const strength = validatePasswordStrength(String(pw || ""));
  if (!strength.isValid) throw fail(strength.errors.join(". "), 400);
};

class OwnerService {
  async login({ username, password }) {
    if (typeof username !== "string" || typeof password !== "string" || !username || !password) {
      throw fail(GENERIC, 401);
    }
    const owner = await Owner.findOne({ username: username.trim().toLowerCase() }).select(
      "+password +loginAttempts +lockUntil",
    );
    if (!owner || !owner.isActive) throw fail(GENERIC, 401);
    if (owner.lockUntil && owner.lockUntil > Date.now()) {
      throw fail(`Account locked. Try again in ${Math.ceil((owner.lockUntil - Date.now()) / 60000)} minute(s)`, 423);
    }
    const ok = await comparePassword(password, owner.password);
    if (!ok) {
      const attempts = (owner.loginAttempts || 0) + 1;
      const update = { loginAttempts: attempts };
      if (attempts >= MAX_ATTEMPTS) {
        update.lockUntil = new Date(Date.now() + LOCK_MS);
        update.loginAttempts = 0;
      }
      await Owner.updateOne({ _id: owner._id }, { $set: update });
      throw fail(GENERIC, 401);
    }
    await Owner.updateOne(
      { _id: owner._id },
      { $set: { loginAttempts: 0, lockUntil: null, lastLogin: new Date() } },
    );
    return { token: signOwnerToken(owner), owner: publicOwner(owner) };
  }

  /** Public dropdown for the AKSOFTECH code: only active owners, only name + username. */
  async loginOptions(code) {
    if (!isOwnerCode(code)) throw fail("Organization code not recognised", 404);
    const owners = await Owner.find({ isActive: true }).select("name username").sort({ name: 1 }).lean();
    return owners.map((o) => ({ name: o.name, username: o.username }));
  }

  async _audit(actor, action, target, details, ip) {
    try {
      await OwnerAuditLog.create({
        actor: actor._id,
        actorUsername: actor.username,
        action,
        target: target._id,
        targetUsername: target.username,
        details: details || "",
        ipAddress: ip || null,
      });
    } catch (err) {
      logger.error(`Failed to write owner audit log: ${err.message}`);
    }
  }

  async _otherActiveOwners(excludeId) {
    return Owner.countDocuments({ isActive: true, _id: { $ne: excludeId } });
  }

  async list() {
    const owners = await Owner.find({}).sort({ createdAt: 1 }).lean();
    return owners.map(managedOwner);
  }

  async create(actor, body = {}, ip) {
    const name = cleanName(body.name);
    const username = normUsername(body.username);
    checkName(name);
    checkUsername(username);
    checkPassword(body.password);
    if (await Owner.exists({ username })) throw fail("This username is already used", 409);
    let owner;
    try {
      owner = await Owner.create({ name, username, password: await hashPassword(body.password) });
    } catch (err) {
      if (err && err.code === 11000) throw fail("This username is already used", 409);
      throw err;
    }
    await this._audit(actor, "OWNER_CREATED", owner, "", ip);
    return managedOwner(owner);
  }

  async update(actor, id, body = {}, ip) {
    const owner = await Owner.findById(id);
    if (!owner) throw fail("Owner not found", 404);
    const changes = [];
    if (body.name !== undefined) {
      const name = cleanName(body.name);
      checkName(name);
      if (name !== owner.name) changes.push("name");
      owner.name = name;
    }
    if (body.username !== undefined) {
      const username = normUsername(body.username);
      checkUsername(username);
      if (username !== owner.username) {
        if (await Owner.exists({ username, _id: { $ne: owner._id } })) throw fail("This username is already used", 409);
        changes.push(`username ${owner.username} → ${username}`);
        owner.username = username;
      }
    }
    let statusAction = null;
    if (body.isActive !== undefined) {
      if (typeof body.isActive !== "boolean") throw fail("isActive must be true or false", 400);
      if (body.isActive !== owner.isActive) {
        if (!body.isActive) {
          if ((await this._otherActiveOwners(owner._id)) < 1) {
            throw fail("You cannot deactivate the last active owner", 400);
          }
          owner.tokenVersion = (owner.tokenVersion || 0) + 1; // end every open session
          statusAction = "OWNER_DEACTIVATED";
        } else {
          statusAction = "OWNER_ACTIVATED";
        }
        owner.isActive = body.isActive;
      }
    }
    if (!changes.length && !statusAction) return managedOwner(owner);
    await owner.save();
    if (changes.length) await this._audit(actor, "OWNER_UPDATED", owner, `Changed ${changes.join(", ")}`, ip);
    if (statusAction) await this._audit(actor, statusAction, owner, "", ip);
    return managedOwner(owner);
  }

  async resetPassword(actor, id, body = {}, ip) {
    if (String(actor._id) === String(id)) {
      throw fail("Use Change password in your own account to change your password", 400);
    }
    const owner = await Owner.findById(id);
    if (!owner) throw fail("Owner not found", 404);
    checkPassword(body.newPassword);
    owner.password = await hashPassword(body.newPassword);
    owner.passwordChangedAt = new Date();
    owner.tokenVersion = (owner.tokenVersion || 0) + 1; // signs them out everywhere
    owner.loginAttempts = 0;
    owner.lockUntil = null;
    await owner.save();
    await this._audit(actor, "OWNER_PASSWORD_RESET", owner, "", ip);
    return managedOwner(owner);
  }

  async remove(actor, id, body = {}, ip) {
    const owner = await Owner.findById(id);
    if (!owner) throw fail("Owner not found", 404);
    // Destructive: the caller must type the account's username back.
    if (normUsername(body.confirmUsername) !== owner.username) {
      throw fail("Type the owner's username to confirm deletion", 400);
    }
    if (owner.isActive && (await this._otherActiveOwners(owner._id)) < 1) {
      throw fail("You cannot delete the last active owner", 400);
    }
    await Owner.deleteOne({ _id: owner._id });
    await this._audit(actor, "OWNER_DELETED", owner, String(actor._id) === String(owner._id) ? "Deleted own account" : "", ip);
    return { _id: owner._id, selfDeleted: String(actor._id) === String(owner._id) };
  }

  async changePassword(ownerId, { currentPassword, newPassword }) {
    const owner = await Owner.findById(ownerId).select("+password");
    if (!owner || !(await comparePassword(String(currentPassword || ""), owner.password))) {
      throw fail("Current password is incorrect", 400);
    }
    const strength = validatePasswordStrength(String(newPassword || ""));
    if (!strength.isValid) throw fail(strength.errors.join(". "), 400);
    owner.password = await hashPassword(newPassword);
    owner.passwordChangedAt = new Date();
    // Tokens issued before this moment stop working; the caller gets a fresh one.
    owner.tokenVersion = (owner.tokenVersion || 0) + 1;
    await owner.save();
    return signOwnerToken(owner);
  }
}

module.exports = new OwnerService();
module.exports.publicOwner = publicOwner;
module.exports.managedOwner = managedOwner;
