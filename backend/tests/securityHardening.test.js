"use strict";
require("./helpers");
process.env.MONGODB_URI ||= "mongodb://placeholder/none";
process.env.JWT_SECRET ||= "x";
process.env.JWT_REFRESH_SECRET ||= "y";
const test = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");
const { verifyAccessToken } = require("../utils/jwtHelper");
const studentService = require("../services/student.service");
const studentRepository = require("../repositories/student.repository");

test("access tokens signed with a different algorithm are refused", () => {
  const opts = { issuer: "school-attendance-system", audience: "school-attendance-client" };
  const good = jwt.sign({ id: "1" }, process.env.JWT_SECRET, { ...opts, algorithm: "HS256" });
  const other = jwt.sign({ id: "1" }, process.env.JWT_SECRET, { ...opts, algorithm: "HS512" });
  assert.equal(verifyAccessToken(good).valid, true);
  assert.equal(verifyAccessToken(other).valid, false);
});

test("a class account cannot open a student of another class", async () => {
  const original = studentRepository.findById;
  studentRepository.findById = async () => ({ _id: "s", class: { _id: "classB" } });
  try {
    await assert.rejects(studentService.getById("s", { role: "class", linkedClass: "classA" }), { statusCode: 403 });
    const ok = await studentService.getById("s", { role: "class", linkedClass: "classB" });
    assert.equal(ok._id, "s");
    const admin = await studentService.getById("s", { role: "admin" });
    assert.equal(admin._id, "s");
  } finally {
    studentRepository.findById = original;
  }
});

test("refresh tokens are saved as a hash, not as the token", () => {
  const repo = require("../repositories/user.repository");
  const h = repo.hashRefreshToken("abc.def.ghi");
  assert.match(h, /^[0-9a-f]{64}$/);
  assert.notEqual(h, "abc.def.ghi");
  assert.equal(h, repo.hashRefreshToken("abc.def.ghi"));
});
