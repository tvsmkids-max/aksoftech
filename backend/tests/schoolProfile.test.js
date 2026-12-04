"use strict";
require("./helpers");
process.env.MONGODB_URI ||= "mongodb://placeholder/none";
process.env.JWT_SECRET ||= "x";
process.env.JWT_REFRESH_SECRET ||= "y";
const test = require("node:test");
const assert = require("node:assert");
const { merge } = require("../services/schoolProfile.service");

test("school record fields win over the built-in profile", () => {
  const p = merge({ name: "ABC School", nameLines: ["ABC", "SCHOOL"], udiseCode: "111", affiliationCode: "222", address: "Here", logo: "data:image/png;base64,AA" });
  assert.deepStrictEqual(p.nameLines, ["ABC", "SCHOOL"]);
  assert.strictEqual(p.diseCode, "111");
  assert.strictEqual(p.affiliationCode, "222");
  assert.strictEqual(p.address, "Here");
  assert.ok(p.logo.startsWith("data:image"));
});
test("empty record falls back so the header never goes blank", () => {
  const p = merge(null);
  assert.ok(p.nameLines.length > 0 && p.diseCode && p.address);
  assert.strictEqual(p.logo, null);
});
test("name is used when nameLines is empty", () => {
  assert.deepStrictEqual(merge({ name: "Only Name", nameLines: [] }).nameLines, ["Only Name"]);
});

test("principal signature is only included when asked for", () => {
  const school = { name: "X", principalSignature: "data:image/png;base64,AAA", logo: "data:image/png;base64,BBB" };
  assert.strictEqual(merge(school).principalSignature, undefined);
  assert.strictEqual(merge(school, { withSignature: true }).principalSignature, "data:image/png;base64,AAA");
  assert.strictEqual(merge(school).logo, "data:image/png;base64,BBB");
});
