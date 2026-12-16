"use strict";
process.env.JWT_SECRET ||= "t";
process.env.JWT_REFRESH_SECRET ||= "t";
process.env.MONGODB_URI ||= "mongodb://localhost/none";
const test = require("node:test");
const assert = require("node:assert");
const Class = require("../models/Class.model");
const AcademicSession = require("../models/AcademicSession.model");
const classService = require("../services/class.service");
const promotion = require("../services/promotion.service");

const S1 = "507f1f77bcf86cd799439011";
const S2 = "507f1f77bcf86cd799439012";
const chain = (v) => { const q = { sort: () => q, select: () => q, lean: async () => v }; return q; };

test("prepareSession creates only the classes the new session is missing", async () => {
  AcademicSession.findById = () => chain({ _id: "x" });
  Class.find = (f) => chain(String(f.session) === S1
    ? [{ name: "LKG", section: "A", teacherLabel: "t" }, { name: "UKG", section: "A" }]
    : [{ name: "LKG", section: "A" }]);
  const made = [];
  classService.create = async (d) => { made.push(d); };
  const out = await promotion.prepareSession({ sourceSessionId: S1, targetSessionId: S2, user: {}, req: {} });
  assert.equal(out.created, 1);
  assert.equal(made[0].name, "UKG");
  assert.equal(String(made[0].session), S2);
});

test("prepareSession refuses the same session", async () => {
  await assert.rejects(() => promotion.prepareSession({ sourceSessionId: S1, targetSessionId: S1 }), /different/);
});
