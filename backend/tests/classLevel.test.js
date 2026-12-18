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

test("jumping more than one step is refused", () => {
  assert.strictEqual(checkShift("Class 1", "Class 4").ok, false);
  assert.strictEqual(checkShift("Class 1", "LKG").ok, false);
  assert.strictEqual(checkShift("Nursery", "UKG").ok, false);
  assert.match(checkShift("Class 1", "Class 4").reason, /one class up or down/);
});

test("same class name in another section is allowed even if unrecognised", () => {
  assert.ok(checkShift("Class 3", "Class 3").ok);
  assert.ok(checkShift("Special", "special").ok);
});

test("unrecognised names are refused with a clear reason", () => {
  const r = checkShift("Class 3", "Mystery");
  assert.strictEqual(r.ok, false);
  assert.match(r.reason, /not recognised/);
});

test("sameClass: sections of one class match, different classes do not", () => {
  const { sameClass } = require("../utils/classLevel");
  assert.equal(sameClass("LKG", "LKG"), true);
  assert.equal(sameClass("Class 1", "1st"), true);
  assert.equal(sameClass("LKG", "UKG"), false);
  assert.equal(sameClass("", ""), false);
});

test("another section keeps marks, another class resets them", () => {
  assert.equal(checkShift("LKG", "LKG").resetsMarks, false);
  assert.equal(checkShift("LKG", "UKG").resetsMarks, true);
});
