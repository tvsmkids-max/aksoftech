"use strict";
// Encryption at rest + masking of student identifiers. No database.
const test = require("node:test");
const assert = require("node:assert");
const crypto = require("crypto");

const KEY1 = crypto.randomBytes(32).toString("base64");
const KEY2 = crypto.randomBytes(32).toString("base64");
process.env.DATA_ENCRYPTION_KEY = KEY1;
delete process.env.DATA_ENCRYPTION_KEY_PREVIOUS;

const fc = require("../utils/fieldCrypto");
const { ApiResponse } = (() => {
  const m = require("../utils/apiResponse");
  return { ApiResponse: m.ApiResponse || m };
})();
const Student = require("../models/Student.model");

test("round trip; random IV; value is not stored in clear", () => {
  const a = fc.encrypt("123412341234");
  const b = fc.encrypt("123412341234");
  assert.ok(a.startsWith("enc:v1:") && !a.includes("1234123412"));
  assert.notStrictEqual(a, b);
  assert.strictEqual(fc.decrypt(a), "123412341234");
});

test("tampering or the wrong key never returns data", () => {
  const a = fc.encrypt("987698769876");
  const flipped = a.slice(0, -2) + (a.endsWith("AA") ? "BB" : "AA");
  assert.strictEqual(fc.decrypt(flipped), null);
  process.env.DATA_ENCRYPTION_KEY = KEY2;
  assert.strictEqual(fc.decrypt(a), null);
  process.env.DATA_ENCRYPTION_KEY_PREVIOUS = KEY1; // rotation: old key still opens old values
  assert.strictEqual(fc.decrypt(a), "987698769876");
  delete process.env.DATA_ENCRYPTION_KEY_PREVIOUS;
  process.env.DATA_ENCRYPTION_KEY = KEY1;
});

test("masking shows only the last four; never the full value", () => {
  assert.strictEqual(fc.maskStored(fc.encrypt("123456789012")), "********9012");
  assert.strictEqual(fc.maskStored("123456789012"), "********9012"); // not migrated yet
  assert.strictEqual(fc.maskStored(""), "");
  assert.strictEqual(fc.maskStored("enc:v1:garbage"), "********");
  assert.ok(fc.looksMasked("********9012") && !fc.looksMasked("123456789012"));
});

test("setter encrypts once, keeps empty, never double-encrypts", () => {
  const e = fc.encryptField(" 123456789012 ");
  assert.strictEqual(fc.decrypt(e), "123456789012");
  assert.strictEqual(fc.encryptField(e), e);
  assert.strictEqual(fc.encryptField(""), "");
});

test("no key: saving a number is refused instead of storing it in clear", () => {
  const saved = process.env.DATA_ENCRYPTION_KEY;
  delete process.env.DATA_ENCRYPTION_KEY;
  assert.throws(() => fc.encryptField("123456789012"), /encryption key/i);
  process.env.DATA_ENCRYPTION_KEY = saved;
});

test("Student model stores encrypted values for all four identifiers", () => {
  const s = new Student({ aadharNumber: "123456789012", penNumber: "PEN12345678", samagraId: "12345678", apaarId: "AP1234567890" });
  for (const f of ["aadharNumber", "penNumber", "samagraId", "apaarId"]) {
    assert.ok(fc.isEncrypted(s.get(f)), f);
  }
  assert.strictEqual(fc.decrypt(s.get("penNumber")), "PEN12345678");
});

test("a query update (edit form) is encrypted too", () => {
  const q = Student.updateOne({}, { $set: { aadharNumber: "123456789012" } });
  const upd = q._castUpdate(q.getUpdate());
  assert.ok(fc.isEncrypted(upd.$set.aadharNumber));
});

test("API responses mask identifiers (nested, lists) and never leak ciphertext", () => {
  const sent = {};
  const res = { locals: {}, status() { return this; }, type() { return this; }, send(t) { sent.t = t; return this; } };
  const enc = fc.encrypt("123456789012");
  new ApiResponse(res).success({ data: [{ name: "A", aadharNumber: enc, nested: { penNumber: "PEN12345678" }, other: enc }] });
  assert.ok(!sent.t.includes("123456789012") && !sent.t.includes("enc:v1:") && !sent.t.includes("PEN12345678"));
  assert.ok(sent.t.includes("********9012"));
  // the reveal endpoint opts out
  const res2 = { locals: { revealIds: true }, status() { return this; }, type() { return this; }, send(t) { sent.t2 = t; return this; } };
  new ApiResponse(res2).success({ data: { aadharNumber: "123456789012" } });
  assert.ok(sent.t2.includes("123456789012"));
});
