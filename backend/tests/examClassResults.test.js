"use strict";
require("./helpers");
process.env.MONGODB_URI ||= "mongodb://placeholder/none";
process.env.JWT_SECRET ||= "x";
process.env.JWT_REFRESH_SECRET ||= "y";
const test = require("node:test");
const assert = require("node:assert");
const { rollupStatus, classState } = require("../services/exam/examResult.service");

const none = (submitted) => ({ state: "none", submitted });
const prep = { state: "prepared", submitted: true };
const pub = { state: "published", submitted: true };

test("one published class does not publish the whole exam", () => {
  assert.strictEqual(rollupStatus([pub, none(false), none(false)]), "marks_entry_in_progress");
});
test("all classes submitted and some published stays Marks Submitted", () => {
  assert.strictEqual(rollupStatus([pub, none(true)]), "marks_submitted");
});
test("every class calculated but not all published -> Results Prepared", () => {
  assert.strictEqual(rollupStatus([pub, prep]), "results_prepared");
});
test("every class published -> Results Published (same as the old exam-wide result)", () => {
  assert.strictEqual(rollupStatus([pub, pub]), "results_published");
});
test("withdrawing one class of a published exam moves it back", () => {
  assert.strictEqual(rollupStatus([pub, none(true)]), "marks_submitted");
  assert.strictEqual(rollupStatus([pub, none(false)]), "marks_entry_in_progress");
});
test("no classes", () => {
  assert.strictEqual(rollupStatus([]), "marks_entry_in_progress");
});
test("class state derives from published row counts", () => {
  assert.strictEqual(classState({ students: 3, published: 3, version: 2 }).state, "published");
  assert.strictEqual(classState({ students: 3, published: 0, version: 1 }).state, "prepared");
  assert.strictEqual(classState({ students: 3, published: 1, version: 1 }).state, "prepared");
});
