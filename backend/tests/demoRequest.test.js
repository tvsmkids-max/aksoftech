"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { sanitizeDemoRequest } = require("../services/demoRequest.service");

const good = { schoolName: "Sunrise School", contactName: "R. Sharma", phone: "+91 98765 43210" };

test("accepts a minimal valid request", () => {
  const r = sanitizeDemoRequest(good);
  assert.strictEqual(r.schoolName, "Sunrise School");
  assert.strictEqual(r.email, "");
  assert.strictEqual(r.plan, "");
});

test("rejects short names and bad phone", () => {
  assert.throws(() => sanitizeDemoRequest({ ...good, schoolName: "A" }), /school name/);
  assert.throws(() => sanitizeDemoRequest({ ...good, contactName: "" }), /your name/);
  assert.throws(() => sanitizeDemoRequest({ ...good, phone: "12345" }), /phone/);
  assert.throws(() => sanitizeDemoRequest({ ...good, phone: "98765abc4321" }), /phone/);
});

test("validates email only when given", () => {
  assert.doesNotThrow(() => sanitizeDemoRequest({ ...good, email: "" }));
  assert.throws(() => sanitizeDemoRequest({ ...good, email: "not-an-email" }), /email/);
  assert.strictEqual(sanitizeDemoRequest({ ...good, email: "A@B.COM" }).email, "a@b.com");
});

test("drops unknown plan/range values and strips markup characters", () => {
  const r = sanitizeDemoRequest({ ...good, plan: "gold", studentRange: "9999", message: "hi <script>x</script>" });
  assert.strictEqual(r.plan, "");
  assert.strictEqual(r.studentRange, "");
  assert.ok(!/[<>]/.test(r.message));
});

test("ignores injected fields like status", () => {
  const r = sanitizeDemoRequest({ ...good, status: "done", ip: "1.1.1.1" });
  assert.strictEqual(r.status, undefined);
  assert.strictEqual(r.ip, undefined);
});
