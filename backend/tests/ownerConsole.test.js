"use strict";
process.env.JWT_SECRET ||= "t";
process.env.JWT_REFRESH_SECRET ||= "t";
process.env.MONGODB_URI ||= "mongodb://localhost/none";
const test = require("node:test");
const assert = require("node:assert");
const School = require("../models/School.model");
const SchoolPayment = require("../models/SchoolPayment.model");
const PlatformAnnouncement = require("../models/PlatformAnnouncement.model");
const billing = require("../services/schoolBilling.service");
const tenantService = require("../services/tenant.service");
const ownerBackup = require("../services/ownerBackup.service");
const announcements = require("../services/announcement.service");

const day = (n) => new Date(Date.now() + n * 86400000);

test("validity states: none / active / expiring / expired", () => {
  const st = billing.subscriptionStatus;
  assert.equal(st({}).state, "none");
  assert.equal(st({ expiryDate: day(200) }).state, "active");
  assert.equal(st({ expiryDate: day(10) }).state, "expiring");
  assert.equal(st({ expiryDate: day(-3) }).state, "expired");
  const today = new Date();
  assert.equal(st({ expiryDate: today }).state, "expiring"); // valid through the end of its last day
});

test("expired school can still sign in unless the owner turned blocking on", async () => {
  tenantService.clearCache();
  const school = { _id: "s1", code: "ABC", status: "active", subscription: { expiryDate: day(-5), enforce: false } };
  School.findOne = () => ({ lean: async () => school });
  assert.ok(await tenantService.resolveByCode("ABC"));
  tenantService.clearCache();
  school.subscription.enforce = true;
  await assert.rejects(tenantService.resolveByCode("ABC"), { statusCode: 403 });
  tenantService.clearCache();
  school.subscription.expiryDate = day(5);
  assert.ok(await tenantService.resolveByCode("ABC"));
});

test("payment: amount, mode and future date are validated; validity can be extended", async () => {
  const school = { _id: "s1", code: "ABC", name: "A", subscription: {}, save: async function () { this.saved = true; } };
  School.findById = async () => school;
  SchoolPayment.findOne = () => ({ sort: () => ({ select: () => ({ lean: async () => ({ receiptNo: "RCP-2026-0007" }) }) }) });
  let made;
  SchoolPayment.create = async (d) => { made = d; return { ...d, toObject() { return d; } }; };
  const owner = { _id: "o1", username: "boss" };
  await assert.rejects(billing.addPayment(owner, "s1", { amount: 0, date: "2026-01-01" }), /amount/i);
  await assert.rejects(billing.addPayment(owner, "s1", { amount: 5, mode: "gold", date: "2026-01-01" }), /mode/i);
  await assert.rejects(billing.addPayment(owner, "s1", { amount: 5, date: day(30).toISOString() }), /future/i);
  const out = await billing.addPayment(owner, "s1", { amount: "1500.456", mode: "upi", date: "2026-03-01", extendValidityTo: "2027-03-31" });
  assert.equal(out.receiptNo, "RCP-2026-0008");
  assert.equal(made.amount, 1500.46);
  assert.equal(new Date(school.subscription.expiryDate).getFullYear(), 2027);
});

test("voiding needs a reason and cannot be repeated", async () => {
  School.findById = async () => ({ _id: "s1", code: "ABC" });
  const doc = { voided: false, receiptNo: "R1", save: async () => {}, toObject() { return this; } };
  SchoolPayment.findOne = async () => doc;
  const owner = { _id: "o1", username: "boss" };
  const id = "64b000000000000000000001";
  await assert.rejects(billing.voidPayment(owner, "s1", id, { reason: "" }), /reason/i);
  await billing.voidPayment(owner, "s1", id, { reason: "entered twice" });
  assert.equal(doc.voided, true);
  await assert.rejects(billing.voidPayment(owner, "s1", id, { reason: "again" }), { statusCode: 409 });
});

test("a school's backup file cannot be restored into another school", () => {
  const school = { code: "ABC" };
  assert.throws(() => ownerBackup._assertFileIsForSchool({ data: { schoolProfile: [{ code: "XYZ" }] } }, school), /not ABC/);
  assert.throws(() => ownerBackup._assertFileIsForSchool({ data: {} }, school), /which school/);
  assert.doesNotThrow(() => ownerBackup._assertFileIsForSchool({ data: { schoolProfile: [{ code: "abc" }] } }, school));
});

test("restore needs the typed confirmation", async () => {
  await assert.rejects(ownerBackup.restore({ _id: "o" }, "s1", { backup: {}, confirm: "no" }), /RESTORE/);
  await assert.rejects(ownerBackup.restorePlatform({ _id: "o" }, { confirm: "" }), /RESTORE/);
});

test("announcement: title/message required, end cannot precede start; schools filtered to valid ids", async () => {
  await assert.rejects(announcements.create({ _id: "o" }, { title: "", message: "x" }), /title/i);
  await assert.rejects(announcements.create({ _id: "o" }, { title: "t", message: "m", startsAt: "2026-05-02", endsAt: "2026-05-01" }), /end/i);
  let made;
  PlatformAnnouncement.create = async (d) => { made = d; return { ...d, toObject() { return d; } }; };
  await announcements.create({ _id: "o", username: "b" }, { title: "t", message: "m", schools: ["bad", "64b000000000000000000001"], severity: "weird" });
  assert.equal(made.schools.length, 1);
  assert.equal(made.severity, "info");
});
