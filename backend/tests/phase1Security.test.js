"use strict";
process.env.MONGODB_URI ||= "mongodb://localhost/test";
process.env.JWT_SECRET ||= "x".repeat(32);
process.env.JWT_REFRESH_SECRET ||= "y".repeat(32);
const test = require("node:test");
const assert = require("node:assert");
const { requireSchoolCode } = require("../middlewares/tenant.middleware");

const run = (query) => {
  const out = {};
  const res = {
    status(c) { out.status = c; return this; },
    json(b) { out.body = b; return this; },
  };
  requireSchoolCode({ query }, res, () => { out.next = true; });
  return out;
};

test("account list needs a school code", () => {
  assert.notStrictEqual(run({}).next, true);
  assert.notStrictEqual(run({ school: "" }).next, true);
});
test("wrong code refused, right code allowed (tenancy off)", () => {
  delete process.env.TENANCY_ENABLED;
  assert.notStrictEqual(run({ school: "NOPE" }).next, true);
  assert.strictEqual(run({ school: "tvsm" }).next, true);
});
test("access token default lifetime is short", () => {
  delete process.env.JWT_EXPIRES_IN;
  delete require.cache[require.resolve("../config/env")];
  assert.strictEqual(require("../config/env").JWT_EXPIRES_IN, "30m");
});
