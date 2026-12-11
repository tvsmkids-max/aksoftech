"use strict";
// AKSOFTECH is the platform-owner code. It must never act as a school code, and
// the normal school code flow (TVSM) must stay exactly as it was.
const test = require("node:test");
const assert = require("node:assert");
const { stub, fresh } = require("./helpers");

stub("config/env", { JWT_SECRET: "test-secret-1", JWT_REFRESH_SECRET: "x", JWT_EXPIRES_IN: "1d", JWT_REFRESH_EXPIRES_IN: "30d", BCRYPT_ROUNDS: 4 });
stub("utils/logger", { warn() {}, info() {}, error() {}, debug() {} });
const schools = [{ code: "TVSM", status: "active", name: "TVSM" }];
stub("models/School.model", {
  findOne: (f) => ({ lean: async () => schools.find((s) => s.code === f.code) || null }),
  exists: async (f) => (schools.find((s) => s.code === f.code) ? { _id: 1 } : null),
});

const call = (mw, req) =>
  new Promise((resolve) => {
    const res = { status(c) { this.code = c; return this; }, json(b) { resolve({ code: this.code, body: b }); return this; } };
    Promise.resolve(mw(req, res, () => resolve({ passed: true }))).catch((e) => resolve({ threw: e }));
  });

for (const enabled of [false, true]) {
  test(`tenancy ${enabled ? "on" : "off"}: AKSOFTECH is not a school code, TVSM still works`, async () => {
    process.env.MULTI_SCHOOL_ENABLED = enabled ? "true" : "false";
    process.env.DEFAULT_SCHOOL_CODE = "TVSM";
    const tenancy = fresh("config/tenancy");
    // make the toggle explicit whatever the env helper is called
    tenancy.enabled = () => enabled;
    tenancy.defaultSchoolCode = () => "TVSM";
    stub("config/tenancy", tenancy);
    const { requireSchoolCode, continueInLoginSchool } = fresh("middlewares/tenant.middleware");
    const tenantService = fresh("services/tenant.service");

    for (const code of ["AKSOFTECH", "aksoftech", " AkSoftech "]) {
      const r = await call(requireSchoolCode, { query: { school: code }, body: {} });
      assert.strictEqual(r.passed, undefined);
      assert.strictEqual(r.code, 404);
      const b = await call(requireSchoolCode, { query: {}, body: { schoolCode: code } });
      assert.strictEqual(b.code, 404);
      await assert.rejects(tenantService.resolveByCode(code), (e) => e.statusCode === 404);
    }
    // body and query disagreeing cannot smuggle the owner code past the check
    if (enabled) {
      const sneaky = await call(continueInLoginSchool, { query: { school: "TVSM" }, body: { schoolCode: "AKSOFTECH" } });
      assert.strictEqual(sneaky.code, 404);
    }
    assert.deepStrictEqual(await call(requireSchoolCode, { query: { school: "tvsm" }, body: {} }), { passed: true });
    if (enabled) assert.strictEqual((await tenantService.resolveByCode("TVSM")).school.code, "TVSM");
  });
}

test("a School cannot be created with the owner code", async () => {
  stub("models/School.model", Object.assign(function () {}, { exists: async () => null }));
  const svc = fresh("services/school.service");
  await assert.rejects(svc.create("o1", { code: "aksoftech", name: "Fake" }), (e) => /reserved/.test(e.message));
});
