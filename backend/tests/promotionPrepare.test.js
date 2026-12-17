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

test("pass out is only for Class 12 and marks students TC", async () => {
  const Student = require("../models/Student.model");
  const S = "507f1f77bcf86cd799439013";
  const C = "507f1f77bcf86cd799439014";
  AcademicSession.findById = () => chain({ _id: S, name: "2026-27" });
  Class.findById = () => chain({ _id: C, name: "Class 11", section: "A", session: S });
  await assert.rejects(() => promotion.executePassOut({ sourceClassId: C, sourceSessionId: S, studentIds: [S], user: {}, req: {} }), /Class 12/);
  Class.findById = () => chain({ _id: C, name: "Class 12", section: "A", session: S });
  let upd;
  Student.updateMany = async (f, u) => { upd = u; return { modifiedCount: 2 }; };
  const out = await promotion.executePassOut({ sourceClassId: C, sourceSessionId: S, studentIds: [S], user: {}, req: {} });
  assert.equal(out.promoted, 2);
  assert.equal(upd.$set.status, "TC");
  assert.equal(upd.$set.isActive, false);
});
