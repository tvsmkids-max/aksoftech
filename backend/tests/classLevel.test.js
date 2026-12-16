"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { classLevel, checkShift } = require("../utils/classLevel");

test("recognises common class names", () => {
  assert.strictEqual(classLevel("Class 1"), 4);
  assert.strictEqual(classLevel("1st"), 4);
  assert.strictEqual(classLevel("Class IV"), 7);
  assert.strictEqual(classLevel("Fifth"), 8);
  assert.strictEqual(classLevel("UKG"), 3);
  assert.strictEqual(classLevel("LKG"), 2);
  assert.strictEqual(classLevel("Nursery"), 1);
  assert.strictEqual(classLevel("Grade 12"), 15);
  assert.strictEqual(classLevel("Mystery"), null);
  assert.strictEqual(classLevel("Class 13"), null);
});

test("one step up or down is allowed, including UKG <-> 1st", () => {
  assert.ok(checkShift("Class 1", "Class 2").ok);
  assert.ok(checkShift("Class 2", "Class 1").ok);
  assert.ok(checkShift("UKG", "Class 1").ok);
  assert.ok(checkShift("Class 1", "UKG").ok);
  assert.ok(checkShift("LKG", "UKG").ok);
});

test("any jump is allowed; two or more classes is flagged far", () => {
  assert.equal(checkShift("Class 1", "Class 4").ok, true);
  assert.equal(checkShift("Class 1", "Class 4").far, true);
  assert.equal(checkShift("LKG", "Class 2").far, true);
  assert.equal(checkShift("Class 1", "Class 2").far, false);
  assert.equal(checkShift("UKG", "Class 1").far, false);
  assert.equal(checkShift("Class 3", "class 3").far, false);
});

test("unrecognised names are allowed and never flagged far", () => {
  const r = checkShift("Class 3", "Mystery");
  assert.equal(r.ok, true);
  assert.equal(r.far, false);
});

test("sameClass: sections of one class match, different classes do not", () => {
  const { sameClass } = require("../utils/classLevel");
  assert.equal(sameClass("LKG", "LKG"), true);
  assert.equal(sameClass("Class 1", "1st"), true);
  assert.equal(sameClass("LKG", "UKG"), false);
  assert.equal(sameClass("", ""), false);
});
