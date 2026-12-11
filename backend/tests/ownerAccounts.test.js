"use strict";
// Owner sign-in via the AKSOFTECH code, owner account management, session
// invalidation and last-active-owner protection. No database: Owner and the
// audit log are replaced by in-memory stand-ins.
const test = require("node:test");
const assert = require("node:assert");
const { stub, fresh } = require("./helpers");

stub("config/env", { JWT_SECRET: "test-secret-1", JWT_REFRESH_SECRET: "x", JWT_EXPIRES_IN: "1d", JWT_REFRESH_EXPIRES_IN: "30d", BCRYPT_ROUNDS: 4 });
stub("utils/logger", { warn() {}, info() {}, error() {}, debug() {} });

let rows = [];
let seq = 0;
const audit = [];
class FakeOwner {
  constructor(d) {
    Object.assign(this, { isActive: true, lastLogin: null, tokenVersion: 0, loginAttempts: 0, lockUntil: null, passwordChangedAt: null, createdAt: new Date(2026, 0, ++seq) }, d);
    this._id = this._id || `o${seq}`;
  }
  async save() {
    if (!rows.includes(this)) rows.push(this);
  }
  static async create(d) {
    if (rows.some((r) => r.username === d.username)) throw Object.assign(new Error("dup"), { code: 11000 });
    const o = new FakeOwner(d);
    rows.push(o);
    return o;
  }
  static _q(list) {
    const q = {
      _sel: null,
      select(f) { q._sel = f; return q; },
      sort() { return q; },
      lean() { return q; },
      then(res, rej) {
        const hidden = ["password", "loginAttempts", "lockUntil"];
        const out = list.map((o) => {
          const c = { ...o };
          if (!(q._sel || "").includes("+password")) hidden.forEach((h) => delete c[h]);
          return c;
        });
        return Promise.resolve(out).then(res, rej);
      },
    };
    return q;
  }
  static find(f = {}) {
    return FakeOwner._q(rows.filter((r) => (f.isActive === undefined ? true : r.isActive === f.isActive)));
  }
  static findOne(f) {
    const q = FakeOwner._q(rows.filter((r) => r.username === f.username));
    const t = q.then;
    q.then = (res, rej) => t.call(q, (arr) => res(rows.find((r) => r.username === f.username) || null), rej);
    return q;
  }
  static findById(id) {
    const p = Promise.resolve(rows.find((r) => r._id === id) || null);
    p.select = () => p; // same document, like a query that still resolves to it
    return p;
  }
  static async exists(f) {
    return rows.find((r) => r.username === f.username && (!f._id || r._id !== f._id.$ne)) ? { _id: 1 } : null;
  }
  static async countDocuments(f) {
    return rows.filter((r) => r.isActive === f.isActive && r._id !== f._id.$ne).length;
  }
  static async deleteOne(f) {
    rows = rows.filter((r) => r._id !== f._id);
  }
  static async updateOne(f, u) {
    Object.assign(rows.find((r) => r._id === f._id), u.$set);
  }
}
stub("models/Owner.model", FakeOwner);
stub("models/OwnerAuditLog.model", { create: async (d) => audit.push(d) });

const svc = fresh("services/owner.service");
const { verifyOwnerToken } = fresh("utils/ownerJwt");
const { authenticateOwner } = fresh("middlewares/ownerAuth.middleware");
const { hashPassword, comparePassword } = fresh("utils/passwordHelper");
const { isOwnerCode, OWNER_ORG_CODE } = fresh("constants/ownerOrg");

const PW = "Strong#Pass1";
const seed = async () => {
  rows = [];
  audit.length = 0;
  const a = new FakeOwner({ _id: "A", name: "Alice", username: "alice", password: await hashPassword(PW) });
  const b = new FakeOwner({ _id: "B", name: "Bob", username: "bob", password: await hashPassword(PW) });
  rows.push(a, b);
  return { a, b };
};

const run = async (token) => {
  const res = { code: null, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  let passed = false;
  await authenticateOwner({ headers: { authorization: `Bearer ${token}` } }, res, () => (passed = true));
  return { passed, res };
};

test("AKSOFTECH code is recognised case-insensitively and nothing else is", () => {
  assert.strictEqual(OWNER_ORG_CODE, "AKSOFTECH");
  for (const ok of ["AKSOFTECH", " aksoftech ", "AkSoftech"]) assert.ok(isOwnerCode(ok));
  for (const no of ["TVSM", "", "AKSOFT", null, undefined, 5, ["AKSOFTECH"]]) assert.ok(!isOwnerCode(no));
});

test("login options: only active owners, only name + username, only for the owner code", async () => {
  const { b } = await seed();
  b.isActive = false;
  rows.push(new FakeOwner({ _id: "C", name: "Cara", username: "cara", password: "HASH" }));
  const opts = await svc.loginOptions("aksoftech");
  assert.deepStrictEqual(opts.map((o) => o.username).sort(), ["alice", "cara"]);
  for (const o of opts) assert.deepStrictEqual(Object.keys(o).sort(), ["name", "username"]);
  await assert.rejects(svc.loginOptions("TVSM"), (e) => e.statusCode === 404);
  await assert.rejects(svc.loginOptions(""), (e) => e.statusCode === 404);
});

test("owner can sign in with the selected username; wrong password and inactive owners cannot", async () => {
  const { b } = await seed();
  const ok = await svc.login({ username: "ALICE ", password: PW });
  assert.ok(verifyOwnerToken(ok.token));
  assert.strictEqual(ok.owner.username, "alice");
  assert.strictEqual(ok.owner.password, undefined);
  await assert.rejects(svc.login({ username: "alice", password: "nope" }), (e) => e.statusCode === 401);
  b.isActive = false;
  await assert.rejects(svc.login({ username: "bob", password: PW }), (e) => e.statusCode === 401);
});

test("create: validates, normalises, hashes, never returns the password, audits", async () => {
  const { a } = await seed();
  const out = await svc.create(a, { name: "  Dev  ", username: "  New.Owner ", password: PW }, "1.2.3.4");
  assert.strictEqual(out.username, "new.owner");
  assert.strictEqual(out.name, "Dev");
  assert.strictEqual(out.password, undefined);
  const saved = rows.find((r) => r.username === "new.owner");
  assert.notStrictEqual(saved.password, PW);
  assert.ok(await comparePassword(PW, saved.password));
  assert.strictEqual(audit.at(-1).action, "OWNER_CREATED");
  assert.ok(!JSON.stringify(audit).includes(PW));
  await assert.rejects(svc.create(a, { name: "X", username: "new.owner", password: PW }), (e) => /2–100/.test(e.message));
  await assert.rejects(svc.create(a, { name: "Dup", username: "ALICE", password: PW }), (e) => e.statusCode === 409);
  await assert.rejects(svc.create(a, { name: "Weak", username: "weakling", password: "password" }), (e) => e.statusCode === 400 && /uppercase|number|special/.test(e.message));
  await assert.rejects(svc.create(a, { name: "Bad", username: "a b!", password: PW }), (e) => e.statusCode === 400);
});

test("list never exposes password, hash, lock or attempt fields", async () => {
  await seed();
  const list = await svc.list();
  assert.strictEqual(list.length, 2);
  for (const o of list) {
    assert.deepStrictEqual(Object.keys(o).sort(), ["_id", "createdAt", "isActive", "lastLogin", "name", "username"]);
  }
});

test("update: name/username/active; duplicate username refused; audit written", async () => {
  const { a, b } = await seed();
  const out = await svc.update(a, "B", { name: "Robert", username: "Rob" });
  assert.strictEqual(out.username, "rob");
  assert.strictEqual(b.name, "Robert");
  assert.ok(audit.some((x) => x.action === "OWNER_UPDATED"));
  await assert.rejects(svc.update(a, "B", { username: "alice" }), (e) => e.statusCode === 409);
  await assert.rejects(svc.update(a, "nope", { name: "Zed" }), (e) => e.statusCode === 404);
  await assert.rejects(svc.update(a, "B", { isActive: "no" }), (e) => e.statusCode === 400);
});

test("deactivating ends the owner's sessions and is audited; reactivating works", async () => {
  const { a, b } = await seed();
  const { token } = await svc.login({ username: "bob", password: PW });
  assert.ok((await run(token)).passed);
  await svc.update(a, "B", { isActive: false });
  const after = await run(token);
  assert.ok(!after.passed);
  assert.strictEqual(after.res.code, 401);
  assert.strictEqual(audit.at(-1).action, "OWNER_DEACTIVATED");
  await svc.update(a, "B", { isActive: true });
  assert.strictEqual(audit.at(-1).action, "OWNER_ACTIVATED");
  // an old token stays dead even after reactivation
  assert.ok(!(await run(token)).passed);
  assert.ok(b.isActive);
});

test("password reset: strength enforced, old password and old sessions stop working", async () => {
  const { a } = await seed();
  const { token } = await svc.login({ username: "bob", password: PW });
  await assert.rejects(svc.resetPassword(a, "B", { newPassword: "weak" }), (e) => e.statusCode === 400);
  assert.ok((await run(token)).passed, "failed reset must not log anyone out");
  const NEW = "Another#Pass9";
  const out = await svc.resetPassword(a, "B", { newPassword: NEW });
  assert.strictEqual(out.password, undefined);
  assert.ok(!(await run(token)).passed, "old session rejected");
  await assert.rejects(svc.login({ username: "bob", password: PW }), (e) => e.statusCode === 401);
  assert.ok((await svc.login({ username: "bob", password: NEW })).token);
  assert.strictEqual(audit.at(-1).action, "OWNER_PASSWORD_RESET");
  assert.ok(!JSON.stringify(audit).includes(NEW));
});

test("reset clears a lockout; resetting your own password here is refused", async () => {
  const { a, b } = await seed();
  b.lockUntil = new Date(Date.now() + 60000);
  b.loginAttempts = 4;
  await svc.resetPassword(a, "B", { newPassword: "Another#Pass9" });
  assert.strictEqual(b.lockUntil, null);
  assert.strictEqual(b.loginAttempts, 0);
  await assert.rejects(svc.resetPassword(a, "A", { newPassword: "Another#Pass9" }), (e) => /own account/.test(e.message));
});

test("own change-password keeps the caller signed in with the fresh token only", async () => {
  await seed();
  const { token: old } = await svc.login({ username: "alice", password: PW });
  const fresh2 = await svc.changePassword("A", { currentPassword: PW, newPassword: "Another#Pass9" });
  assert.ok((await run(fresh2)).passed);
  assert.ok(!(await run(old)).passed);
});

test("last active owner can be neither deactivated nor deleted", async () => {
  const { a, b } = await seed();
  await svc.update(a, "B", { isActive: false });
  await assert.rejects(svc.update(a, "A", { isActive: false }), (e) => /last active owner/.test(e.message));
  await assert.rejects(svc.remove(a, "A", { confirmUsername: "alice" }), (e) => /last active owner/.test(e.message));
  assert.ok(rows.includes(a) && a.isActive);
  // an inactive owner is not "the last active": deleting it is fine
  const out = await svc.remove(a, "B", { confirmUsername: "bob" });
  assert.strictEqual(out.selfDeleted, false);
  assert.ok(!rows.includes(b));
});

test("delete needs the username typed back; self-delete is allowed only with another active owner", async () => {
  const { a } = await seed();
  await assert.rejects(svc.remove(a, "B", {}), (e) => /confirm/.test(e.message));
  await assert.rejects(svc.remove(a, "B", { confirmUsername: "wrong" }), (e) => /confirm/.test(e.message));
  assert.strictEqual(rows.length, 2);
  const out = await svc.remove(a, "A", { confirmUsername: "ALICE" });
  assert.strictEqual(out.selfDeleted, true);
  assert.strictEqual(rows.length, 1);
  assert.strictEqual(audit.at(-1).action, "OWNER_DELETED");
  // the deleted owner's token no longer works
  const t = require("../utils/ownerJwt").signOwnerToken({ _id: "A", tokenVersion: 0 });
  assert.ok(!(await run(t)).passed);
});

test("a school token or a missing token cannot reach owner management", async () => {
  await seed();
  const { generateAccessToken } = fresh("utils/jwtHelper");
  assert.ok(!(await run(generateAccessToken({ id: "A", role: "admin" }))).passed);
  assert.ok(!(await run("")).passed);
});

test("routes: every account route sits behind owner authentication; login-options is public", () => {
  const router = fresh("routes/owner.routes");
  const layers = router.stack;
  const authIdx = layers.findIndex((l) => !l.route && l.name === "authenticateOwner");
  assert.ok(authIdx > 0);
  const pos = (path, method) => layers.findIndex((l) => l.route && l.route.path === path && l.route.methods[method]);
  assert.ok(pos("/login-options", "get") < authIdx, "login-options is public");
  for (const [p, m] of [["/accounts", "get"], ["/accounts", "post"], ["/accounts/:id", "put"], ["/accounts/:id/reset-password", "post"], ["/accounts/:id", "delete"]]) {
    const i = pos(p, m);
    assert.ok(i > authIdx, `${m} ${p} must be after authenticateOwner`);
  }
});
