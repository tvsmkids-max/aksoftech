"use strict";
process.env.JWT_SECRET ||= "t";
process.env.JWT_REFRESH_SECRET ||= "t";
process.env.MONGODB_URI ||= "mongodb://localhost/none";
const test = require("node:test");
const assert = require("node:assert");
const School = require("../models/School.model");
const Settings = require("../models/Settings.model");
const tenantContext = require("../utils/tenantContext");
const sync = require("../services/schoolIdentitySync.service");

test("owner edit is copied into the school's Settings", async () => {
  const saved = {};
  const doc = { save: async function () { Object.assign(saved, this); } };
  Settings.findOne = async () => doc;
  const school = { _id: "s1", code: "ABC", name: "New Name", address: "New Address", phone: "1", email: "a@b.co", logo: null };
  await sync.schoolToSettings(school, { name: "New Name", address: "New Address" });
  assert.equal(saved.schoolName, "New Name");
  assert.equal(saved.address, "New Address");
  assert.equal(saved.phone, undefined); // untouched fields are not copied
});

test("school's own Settings edit is copied to the school record, renaming follows name lines", async () => {
  const rec = { name: "Old", nameLines: ["Old"], address: "x", phone: "", email: "", logo: null, save: async function () { rec.saved = true; } };
  School.findById = async () => rec;
  const settings = { schoolName: "Brand New", address: "Road 1" };
  await tenantContext.run("s1", false, () => sync.settingsToSchool(settings, { schoolName: "Brand New", address: "Road 1" }));
  assert.equal(rec.name, "Brand New");
  assert.equal(rec.address, "Road 1");
  assert.deepEqual(rec.nameLines, []);
  assert.equal(rec.saved, true);
});

test("a custom two-line header is kept when the name changes", async () => {
  const rec = { name: "Old School", nameLines: ["Old", "School"].concat([]), address: "", phone: "", email: "", logo: null, save: async () => {} };
  rec.nameLines = ["Line One", "Line Two"];
  School.findById = async () => rec;
  await tenantContext.run("s1", false, () => sync.settingsToSchool({ schoolName: "Renamed" }, { schoolName: "Renamed" }));
  assert.deepEqual(rec.nameLines, ["Line One", "Line Two"]);
});
