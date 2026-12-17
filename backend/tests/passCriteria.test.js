"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { passingMarksFor, overallFromPercentage, subjectResult } = require("../services/exam/examMarksRules");

test("passing marks are the exam's pass percentage of the written marks", () => {
  assert.equal(passingMarksFor({ maxMarks: 100 }, 33), 33);
  assert.equal(passingMarksFor({ maxMarks: 100, internalMax: 20 }, 40), 32); // written 80 * 40%
  assert.equal(passingMarksFor({ maxMarks: 50 }), 16.5); // default 33%
});

test("overall result uses the exam's minimum percentage", () => {
  assert.equal(overallFromPercentage(40, false, 40), "PASS");
  assert.equal(overallFromPercentage(39.9, false, 40), "FAIL");
  assert.equal(overallFromPercentage(33, false), "PASS");
  assert.equal(overallFromPercentage(90, true, 40), "INCOMPLETE");
});

test("subject result follows the derived passing marks", () => {
  const s = { maxMarks: 100, passingMarks: passingMarksFor({ maxMarks: 100 }, 45) };
  assert.equal(subjectResult(s, { marks: 45 }), "pass");
  assert.equal(subjectResult(s, { marks: 44 }), "fail");
});
