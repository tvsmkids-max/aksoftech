"use strict";
// Request values must be plain ids/strings before they are used in a query.
const test = require("node:test");
const assert = require("node:assert");
const { oid, oidList, text } = require("../utils/safeId");

const ID = "507f1f77bcf86cd799439011";

test("valid ids pass; operator objects, arrays and junk are refused", () => {
  assert.strictEqual(oid(ID), ID);
  assert.strictEqual(oid(undefined), undefined);
  assert.throws(() => oid({ $ne: null }), /Invalid/);
  assert.throws(() => oid([ID]), /Invalid/);
  assert.throws(() => oid("abc"), /Invalid/);
  assert.throws(() => oid(123), /Invalid/);
});

test("lists: every item is checked; non-arrays pass through for the caller's own check", () => {
  assert.deepStrictEqual(oidList([ID]), [ID]);
  assert.throws(() => oidList([ID, { $gt: "" }]), /Invalid/);
  assert.strictEqual(oidList(undefined), undefined);
});

test("text refuses arrays/objects (type confusion), trims strings", () => {
  assert.strictEqual(text("  Present "), "Present");
  assert.throws(() => text(["Present"]), /Invalid/);
  assert.throws(() => text({ $ne: 1 }), /Invalid/);
});

test("services refuse tampered ids before querying", async () => {
  process.env.JWT_SECRET = process.env.JWT_SECRET || "t";
  process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || "t2";
  process.env.MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:1/none";
  const shift = require("../services/shift.service");
  await assert.rejects(() => shift.preview({ sourceClassId: { $ne: null }, targetClassId: ID, user: {} }), /Invalid/);
  await assert.rejects(() => shift.execute({ sourceClassId: ID, targetClassId: ID.replace("1", "2"), studentIds: [{ $ne: null }], user: {} }), /Invalid/);
  const promo = require("../services/promotion.service");
  await assert.rejects(() => promo.preview({ sourceClassId: ID, sourceSessionId: { $gt: "" }, targetClassId: ID, targetSessionId: ID }), /Invalid/);
  const ext = require("../services/externalApi.service");
  await assert.rejects(() => ext.getAttendanceRecords({ status: ["Present"] }), /Invalid/);
});
