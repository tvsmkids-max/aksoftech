"use strict";

const crypto = require("crypto");

const BaseRepository = require("./base.repository");
const User = require("../models/User.model");

const hashRefreshToken = (token) => crypto.createHash("sha256").update(String(token)).digest("hex");

class UserRepository extends BaseRepository {
  constructor() {
    super(User);
  }

  hashRefreshToken(token) {
    return hashRefreshToken(token);
  }

  async findByEmail(email, includePassword = false) {
    const query = User.findOne({ email: email.toLowerCase() });
    if (includePassword) {
      query.select("+password +refreshTokens +loginAttempts +lockUntil");
    }
    return query.lean();
  }

  async findByIdWithAuth(id) {
    return User.findById(id)
      .select("+password +refreshTokens +loginAttempts +lockUntil")
      .lean();
  }

  // Only a SHA-256 fingerprint of each refresh token is stored, so a copy of the
  // database cannot be used to sign in. At most the latest 10 sessions are kept.
  async addRefreshToken(userId, token) {
    return User.findByIdAndUpdate(
      userId,
      { $push: { refreshTokens: { $each: [hashRefreshToken(token)], $slice: -10 } } },
      { new: true },
    );
  }

  async removeRefreshToken(userId, token) {
    return User.findByIdAndUpdate(
      userId,
      // The raw value is also removed so sessions saved before hashing can sign out.
      { $pull: { refreshTokens: { $in: [hashRefreshToken(token), token] } } },
      { new: true },
    );
  }

  async clearRefreshTokens(userId) {
    return User.findByIdAndUpdate(userId, { $set: { refreshTokens: [] } });
  }

  async updatePassword(userId, hashedPassword) {
    return User.findByIdAndUpdate(userId, {
      $set: {
        password: hashedPassword,
        passwordChangedAt: new Date(),
        refreshTokens: [],
      },
    });
  }

  async getActiveUsers(role = null) {
    const filter = { isActive: true };
    if (role) filter.role = role;
    return User.find(filter).select("-password").lean();
  }
}

module.exports = new UserRepository();
