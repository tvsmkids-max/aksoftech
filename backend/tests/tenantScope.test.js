"use strict";
// Database-free isolation tests: they run the plugin's own hooks against
// queries that are never executed, so no data can be touched.
const test = require("node:test");
const assert = require("node:assert");
const mongoose = require("mongoose");
require("./helpers");
// Placeholders only so models can be imported; no connection is ever made.
process.env.MONGODB_URI ||= "mongodb://invalid.invalid/none";
process.env.JWT_SECRET ||= "test";
process.env.JWT_REFRESH_SECRET ||= "test";

const tenantScope = require("../models/plugins/tenantScope");
const ctx = require("../utils/tenantContext");

const schema = new mongoose.Schema({ a: Number });
schema.plugin(tenantScope);
const M = mongoose.model("TenantProbe", schema);
const H = M.schema.s.hooks;
// Run the model's hooks, minus Mongoose's own document-level sharding hooks (they
// expect a document, not the query these tests pass in).
const pre = (name, ctxObj, args = []) => {
  const k = H.clone();
  k._pres.set(name, (k._pres.get(name) || []).filter((h) => !String(h.fn?.name).startsWith("shardingPlugin")));
  return k.execPre(name, ctxObj, args);
};

const A = new mongoose.Types.ObjectId();
const B = new mongoose.Types.ObjectId();
const on = (fn) => {
  process.env.TENANCY_ENABLED = "true";
  delete process.env.TENANCY_STRICT;
  return Promise.resolve(fn()).finally(() => {
    delete process.env.TENANCY_ENABLED;
    delete process.env.TENANCY_STRICT;
  });
};
const str = (o) => JSON.parse(JSON.stringify(o));

test("OFF by default: nothing is changed (app behaves as before)", async () => {
  await ctx.run(A, true, async () => {
    const q = M.find({ a: 1 });
    await pre("find", q);
    assert.deepStrictEqual(q.getFilter(), { a: 1 });
    const d = new M({ a: 1 });
    await pre("save", d);
    assert.strictEqual(d.school, undefined);
  });
});

test("reads are limited to the active school and a foreign school filter is overridden", () =>
  on(() =>
    ctx.run(A, false, async () => {
      for (const op of ["find", "findOne", "countDocuments", "deleteMany", "updateOne"]) {
        const q = op === "updateOne" ? M.updateOne({ a: 1, school: B }, { $set: { a: 2 } }) : M[op]({ a: 1, school: B });
        await pre(op, q);
        assert.deepStrictEqual(str(q.getFilter()), { a: 1, school: String(A) }, op);
      }
    }),
  ));

test("default school also sees untagged legacy records; strict mode removes that", () =>
  on(async () => {
    await ctx.run(A, true, async () => {
      const q = M.find({});
      await pre("find", q);
      assert.deepStrictEqual(str(q.getFilter()), { school: { $in: [String(A), null] } });
      process.env.TENANCY_STRICT = "true";
      const q2 = M.find({});
      await pre("find", q2);
      assert.deepStrictEqual(str(q2.getFilter()), { school: String(A) });
    });
    // a non-default school never sees legacy records
    process.env.TENANCY_STRICT = "";
    await ctx.run(B, false, async () => {
      const q = M.find({});
      await pre("find", q);
      assert.deepStrictEqual(str(q.getFilter()), { school: String(B) });
    });
  }));

test("a payload cannot move a record to another school; upserts are stamped", () =>
  on(() =>
    ctx.run(A, false, async () => {
      const u = M.updateMany({ a: 1 }, { $set: { a: 2, school: B }, $unset: { school: 1 } }, { upsert: true });
      await pre("updateMany", u);
      const upd = str(u.getUpdate());
      assert.strictEqual(upd.$set.school, undefined);
      assert.strictEqual(upd.$unset.school, undefined);
      assert.strictEqual(upd.$setOnInsert.school, String(A));

      const d = new M({ a: 1, school: B });
      await pre("save", d);
      assert.strictEqual(String(d.school), String(A));

      const docs = [{ a: 1, school: B }, { a: 2 }];
      await pre("insertMany", M, [docs]);
      assert.ok(docs.every((x) => String(x.school) === String(A)));
    }),
  ));

test("aggregates start with the school match", () =>
  on(() =>
    ctx.run(A, false, async () => {
      const ag = M.aggregate([{ $group: { _id: "$a" } }]);
      await pre("aggregate", ag);
      assert.deepStrictEqual(str(ag.pipeline()[0]), { $match: { school: String(A) } });
      assert.strictEqual(ag.pipeline().length, 2);
    }),
  ));

test("bulkWrite operations are scoped and stamped", () =>
  on(() =>
    ctx.run(A, false, async () => {
      const ops = [
        { insertOne: { document: { a: 1, school: B } } },
        { updateOne: { filter: { a: 1, school: B }, update: { $set: { a: 3, school: B } }, upsert: true } },
        { deleteMany: { filter: { a: 9 } } },
        { replaceOne: { filter: { a: 5 }, replacement: { a: 6, school: B } } },
      ];
      await pre("bulkWrite", M, [ops]);
      assert.strictEqual(String(ops[0].insertOne.document.school), String(A));
      assert.strictEqual(String(ops[1].updateOne.filter.school), String(A));
      assert.strictEqual(ops[1].updateOne.update.$set.school, undefined);
      assert.strictEqual(String(ops[1].updateOne.update.$setOnInsert.school), String(A));
      assert.strictEqual(String(ops[2].deleteMany.filter.school), String(A));
      assert.strictEqual(String(ops[3].replaceOne.replacement.school), String(A));
    }),
  ));

test("no school context (scripts, owner tools, login lookups) means no scoping", () =>
  on(async () => {
    const q = M.find({ a: 1 });
    await pre("find", q);
    assert.deepStrictEqual(q.getFilter(), { a: 1 });
    await ctx.runUnscoped(async () => {
      const q2 = M.find({ a: 1 });
      await pre("find", q2);
      assert.deepStrictEqual(q2.getFilter(), { a: 1 });
    });
  }));

test("two schools in flight at once never share a context", () =>
  on(async () => {
    const run = (id) =>
      ctx.run(id, false, async () => {
        await new Promise((r) => setTimeout(r, Math.random() * 15));
        const q = M.find({});
        await pre("find", q);
        return String(q.getFilter().school);
      });
    const out = await Promise.all([A, B, A, B, A, B].map(run));
    assert.deepStrictEqual(out, [A, B, A, B, A, B].map(String));
  }));

test("every school-owned model carries the plugin; platform models do not", () => {
  const owned = [
    "User", "Student", "Class", "Teacher", "Attendance", "Holiday", "AcademicSession", "Settings",
    "ActivityLog", "ManagementAccess", "ExternalApiKey",
  ];
  const exams = ["Exam", "ExamAuditLog", "ExamClassConfig", "ExamMarks", "ExamMarksSubmission", "ExamRankApproval",
    "ExamReportCardMeta", "ExamResult", "ExamRollNumber", "ExamSubject", "ExamTimetableEntry"];
  const load = (n) => (exams.includes(n) ? require(`../models/exam/${n}.model`) : require(`../models/${n}.model`));
  for (const n of [...owned, ...exams]) assert.ok(load(n).schema.path("school"), `${n} must have a school field`);
  for (const n of ["Owner", "School", "PlatformSettings"]) assert.ok(!load(n).schema.path("school"), `${n} must stay unscoped`);
});
