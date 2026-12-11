"use strict";
// Owner management of a school's login accounts + first admin at school creation.
// No database: models are in-memory stand-ins.
const test = require("node:test");
const assert = require("node:assert");
const { stub, fresh } = require("./helpers");

stub("config/env", { JWT_SECRET: "t", JWT_REFRESH_SECRET: "x", JWT_EXPIRES_IN: "1d", JWT_REFRESH_EXPIRES_IN: "30d", BCRYPT_ROUNDS: 4 });
stub("utils/logger", { warn() {}, info() {}, error() {}, debug() {} });

const oid = (n) => `507f1f77bcf86cd7994390${String(n).padStart(2, "0")}`;
let users = [];
let seq = 0;
const matchSchool = (u, c) => {
  const eq = (v) => (v && typeof v === "object" && "$exists" in v ? u.school === undefined : u.school === v);
  if (c.$or) return c.$or.some((o) => eq(o.school === null ? undefined : o.school) || (o.school === null && u.school == null) || (o.school && o.school.$exists === false && u.school === undefined) || u.school === o.school);
  return u.school === c.school;
};
const match = (u, f) =>
  matchSchool(u, f) &&
  (f.role === undefined || u.role === f.role) &&
  (f.isActive === undefined || u.isActive === f.isActive) &&
  (f._id === undefined || (f._id.$ne ? u._id !== f._id.$ne : u._id === f._id)) &&
  (!(f.name instanceof RegExp) || f.name.test(u.name));
const chain = (rows) => {
  const q = { select: () => q, populate: () => q, sort: () => q, lean: () => q, then: (a, b) => Promise.resolve(rows.map((r) => ({ ...r }))).then(a, b) };
  return q;
};
const User = {
  async create(d) { const u = { _id: oid(++seq), isActive: true, ...d }; users.push(u); return u; },
  find: (f) => chain(users.filter((u) => match(u, f))),
  async findOne(f) { const u = users.find((x) => match(x, f)); return u ? { ...u } : null; },
  async exists(f) { return users.some((u) => match(u, f)) ? { _id: 1 } : null; },
  async countDocuments(f) { return users.filter((u) => match(u, f)).length; },
  async updateOne(f, up) { const u = users.find((x) => x._id === f._id); Object.assign(u, up.$set); },
  async deleteOne(f) { users = users.filter((u) => u._id !== f._id); },
};
const noop = { updateMany: async () => {}, findOne: async () => null, deleteOne: async () => {} };
let schools = [];
const audit = [];
stub("models/User.model", User);
stub("models/Attendance.model", noop);
stub("models/Teacher.model", noop);
stub("models/Class.model", noop);
stub("models/OwnerAuditLog.model", { create: async (d) => audit.push(d) });
const School = {
  async exists(f) { return schools.some((s) => s.code === f.code) ? 1 : null; },
  findById: (id) => ({ lean: async () => schools.find((s) => s._id === id) || null }),
  async deleteOne(f) { schools = schools.filter((s) => s._id !== f._id); },
  async findByIdAndUpdate(id, up) { const s = schools.find((x) => x._id === id); Object.assign(s, up.$set); return { ...s, toObject: () => s }; },
};
function FakeSchool(d) { Object.assign(this, d, { _id: oid(90 + schools.length), logo: null }); }
FakeSchool.prototype.save = async function () { schools.push(this); };
FakeSchool.prototype.toObject = function () { return this; };
Object.assign(FakeSchool, School, { SCHOOL_STATUS: { ACTIVE: "active", SUSPENDED: "suspended", ARCHIVED: "archived" } });
stub("models/School.model", FakeSchool);
stub("utils/imageData", { checkImageDataUrl: (v) => v });

const schoolService = fresh("services/school.service");
const userService = fresh("services/schoolUser.service");
const owner = { _id: "own1", username: "boss" };
const GOOD = "Str0ng!Pass";

test.beforeEach(() => { users = []; schools = []; audit.length = 0; seq = 0; });

test("a new school gets its first admin so the login list is not empty", async () => {
  const s = await schoolService.create(owner._id, { code: "ABC", name: "ABC School", adminName: "Principal", adminPassword: GOOD }, owner);
  const list = await userService.list(s._id);
  assert.strictEqual(list.length, 1);
  assert.strictEqual(list[0].role, "admin");
  assert.strictEqual(users[0].school, s._id);
  assert.notStrictEqual(users[0].password, GOOD); // hashed
  assert.ok(!("password" in list[0]));
});

test("school creation needs an admin name and a strong password, and leaves nothing behind on failure", async () => {
  await assert.rejects(() => schoolService.create(owner._id, { code: "ABC", name: "A" }, owner), /Admin name/);
  await assert.rejects(() => schoolService.create(owner._id, { code: "ABC", name: "A", adminName: "Pri", adminPassword: "weak" }, owner), /password/i);
  assert.strictEqual(schools.length, 0);
});

test("accounts are limited to their own school", async () => {
  const a = await schoolService.create(owner._id, { code: "AAA", name: "A", adminName: "Admin A", adminPassword: GOOD }, owner);
  const b = await schoolService.create(owner._id, { code: "BBB", name: "B", adminName: "Admin B", adminPassword: GOOD }, owner);
  const bUser = (await userService.list(b._id))[0];
  await assert.rejects(() => userService.setActive(owner, a._id, bUser._id, false), /not found/i);
});

test("last active admin cannot be deactivated or deleted; another admin frees it", async () => {
  const s = await schoolService.create(owner._id, { code: "ABC", name: "A", adminName: "Principal", adminPassword: GOOD }, owner);
  const first = (await userService.list(s._id))[0];
  await assert.rejects(() => userService.setActive(owner, s._id, first._id, false), /last active admin/);
  await assert.rejects(() => userService.remove(owner, s._id, first._id, { confirmName: "Principal" }), /last active admin/);
  await userService.createAdmin(owner, s._id, { name: "Vice", password: GOOD });
  await userService.remove(owner, s._id, first._id, { confirmName: "Principal" });
  assert.strictEqual((await userService.list(s._id)).length, 1);
});

test("delete needs the name typed; reset enforces rules; everything is audited", async () => {
  const s = await schoolService.create(owner._id, { code: "ABC", name: "A", adminName: "Principal", adminPassword: GOOD }, owner);
  const v = await userService.createAdmin(owner, s._id, { name: "Vice", password: GOOD });
  await assert.rejects(() => userService.remove(owner, s._id, v._id, { confirmName: "nope" }), /confirm/i);
  await assert.rejects(() => userService.resetPassword(owner, s._id, v._id, { password: "weak" }), /Password/);
  await userService.resetPassword(owner, s._id, v._id, { password: "N3w!Passw0rd" });
  await userService.remove(owner, s._id, v._id, { confirmName: "Vice" });
  const kinds = audit.map((a) => a.action);
  assert.ok(["SCHOOL_USER_CREATED", "SCHOOL_USER_PASSWORD_RESET", "SCHOOL_USER_DELETED"].every((k) => kinds.includes(k)));
  assert.ok(audit.every((a) => !JSON.stringify(a).includes(GOOD)));
});

test("class PIN reset must be five digits", async () => {
  const s = await schoolService.create(owner._id, { code: "ABC", name: "A", adminName: "Principal", adminPassword: GOOD }, owner);
  users.push({ _id: oid(70), role: "class", name: "Class 1-A", isActive: true, school: s._id });
  await assert.rejects(() => userService.resetPassword(owner, s._id, oid(70), { password: "123" }), /5 digits/);
  await userService.resetPassword(owner, s._id, oid(70), { password: "12345" });
});

test("archiving a school is audited and restoring works", async () => {
  const s = await schoolService.create(owner._id, { code: "ABC", name: "A", adminName: "Principal", adminPassword: GOOD }, owner);
  await schoolService.setStatus(owner._id, s._id, "archived", owner);
  assert.strictEqual(schools[0].status, "archived");
  await schoolService.setStatus(owner._id, s._id, "active", owner);
  assert.ok(audit.some((a) => a.action === "SCHOOL_ARCHIVED") && audit.some((a) => a.action === "SCHOOL_RESTORED"));
});
