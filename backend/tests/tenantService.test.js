"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { stub, fresh } = require("./helpers");

const schools = {
  def: { _id: "d1", code: "TVSM", status: "active" },
  other: { _id: "o1", code: "ABC", status: "active" },
  sus: { _id: "s1", code: "OLD", status: "suspended" },
};
let lookups = 0;
stub("models/School.model", {
  findOne: ({ code }) => ({ lean: async () => (lookups++, Object.values(schools).find((s) => s.code === code) || null) }),
  findById: (id) => ({ lean: async () => (lookups++, Object.values(schools).find((s) => s._id === id) || null) }),
});
const svc = fresh("services/tenant.service");

test("user without a school tag resolves to the default school", async () => {
  svc.clearCache();
  const t = await svc.resolveForUser({ _id: "u1" });
  assert.strictEqual(t.school.code, "TVSM");
  assert.strictEqual(t.isDefault, true);
});

test("user tagged with another school resolves to that school, not the default", async () => {
  svc.clearCache();
  const t = await svc.resolveForUser({ _id: "u2", school: "o1" });
  assert.strictEqual(t.school.code, "ABC");
  assert.strictEqual(t.isDefault, false);
});

test("suspended or missing schools are refused", async () => {
  svc.clearCache();
  await assert.rejects(() => svc.resolveForUser({ school: "s1" }), (e) => e.statusCode === 403);
  await assert.rejects(() => svc.resolveForUser({ school: "zzz" }), (e) => e.statusCode === 503);
});

test("school lookups are cached briefly", async () => {
  svc.clearCache();
  lookups = 0;
  await svc.resolveForUser({ school: "o1" });
  await svc.resolveForUser({ school: "o1" });
  assert.strictEqual(lookups, 1);
});

test("continueInSchool: off = plain next(); on = next() runs inside that school", async () => {
  stub("utils/apiResponse", { sendResponse: (res) => ({ error: ({ message, statusCode }) => (res.out = { message, statusCode }) }) });
  const ctx = fresh("utils/tenantContext");
  const { continueInSchool } = fresh("middlewares/tenant.middleware");
  let seen = "unset";
  const next = () => {
    seen = ctx.current();
  };
  svc.clearCache();
  await continueInSchool({}, {}, next, "o1");
  assert.strictEqual(seen, null); // switch is off: no school context at all

  process.env.TENANCY_ENABLED = "true";
  try {
    const req = {};
    await continueInSchool(req, {}, next, "o1");
    assert.strictEqual(seen.isDefault, false);
    assert.strictEqual(req.school.code, "ABC");
    await continueInSchool({}, {}, next, null);
    assert.strictEqual(seen.isDefault, true);
    const res = {};
    seen = "unset";
    await continueInSchool({}, res, next, "s1"); // suspended school
    assert.strictEqual(seen, "unset");
    assert.strictEqual(res.out.statusCode, 403);
  } finally {
    delete process.env.TENANCY_ENABLED;
  }
});

test("login school code: blank = default school, unknown/odd codes refused, suspended refused", async () => {
  svc.clearCache();
  assert.strictEqual((await svc.resolveByCode("")).school.code, "TVSM");
  assert.strictEqual((await svc.resolveByCode(undefined)).isDefault, true);
  assert.strictEqual((await svc.resolveByCode(" abc ")).school.code, "ABC");
  for (const bad of ["NOPE", "x", "A B", "{$ne:1}", "WAYTOOLONGCODE1"]) {
    await assert.rejects(() => svc.resolveByCode(bad), (e) => e.statusCode === 404, bad);
  }
  await assert.rejects(() => svc.resolveByCode("OLD"), (e) => e.statusCode === 403);
  const info = await svc.publicInfo("abc");
  assert.deepStrictEqual(Object.keys(info).sort(), ["code", "logo", "name", "nameLines"]);
});

test("continueInLoginSchool: scopes login to the typed code; object codes refused; off = untouched", async () => {
  stub("utils/apiResponse", { sendResponse: (res) => ({ error: ({ message, statusCode }) => (res.out = { message, statusCode }) }) });
  const ctx = fresh("utils/tenantContext");
  const { continueInLoginSchool } = fresh("middlewares/tenant.middleware");
  let seen = "unset";
  const next = () => {
    seen = ctx.current();
  };
  await continueInLoginSchool({ query: {}, body: {} }, {}, next);
  assert.strictEqual(seen, null); // off

  process.env.TENANCY_ENABLED = "true";
  try {
    svc.clearCache();
    await continueInLoginSchool({ query: { school: "abc" }, body: {} }, {}, next);
    assert.strictEqual(seen.isDefault, false);
    await continueInLoginSchool({ query: {}, body: { schoolCode: "TVSM" } }, {}, next);
    assert.strictEqual(seen.isDefault, true);
    await continueInLoginSchool({ query: {}, body: {} }, {}, next); // no code -> default
    assert.strictEqual(seen.isDefault, true);
    const res = {};
    seen = "unset";
    await continueInLoginSchool({ query: {}, body: { schoolCode: { $ne: "" } } }, res, next);
    assert.strictEqual(seen, "unset");
    assert.strictEqual(res.out.statusCode, 404);
  } finally {
    delete process.env.TENANCY_ENABLED;
  }
});
