"use strict";
process.env.JWT_SECRET ||= "t";
process.env.JWT_REFRESH_SECRET ||= "t";
process.env.MONGODB_URI ||= "mongodb://localhost/none";
const test = require("node:test");
const assert = require("node:assert");
const User = require("../models/User.model");
const Settings = require("../models/Settings.model");
const auth = require("../services/auth.service");

const mk = (id, name, session) => ({ _id: id, name, role: "class", linkedClass: { _id: "c" + id, name: "LKG", section: "A", session } });
const stub = (users, active) => {
  User.find = () => { const q = { select: () => q, populate: () => q, lean: async () => users }; return q; };
  Settings.getSettings = async () => ({ activeSession: active });
};

test("login list shows only the active session's classes", async () => {
  stub([mk("1", "old", "s1"), mk("2", "new", "s2")], "s2");
  const out = await auth.getLoginOptions();
  assert.deepEqual(out.map((o) => o._id), ["2"]);
});

test("login list falls back to everything when the active session has no class login", async () => {
  stub([mk("1", "old", "s1")], "s2");
  assert.equal((await auth.getLoginOptions()).length, 1);
});
