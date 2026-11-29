"use strict";

const mongoose = require("mongoose");
const tenancy = require("../../config/tenancy");
const tenantContext = require("../../utils/tenantContext");

const QUERY_OPS = [
  "find", "findOne", "findOneAndUpdate", "findOneAndDelete", "findOneAndReplace",
  "updateOne", "updateMany", "replaceOne", "deleteOne", "deleteMany",
  "countDocuments", "count", "distinct",
];

/** The active school's ObjectId, or null when scoping is off / not in a school request. */
const activeSchool = () => {
  if (!tenancy.enabled()) return null;
  const ctx = tenantContext.current();
  return ctx && ctx.schoolId ? ctx.schoolId : null;
};
const isDefaultSchool = () => !!tenantContext.current()?.isDefault;

/**
 * Condition for the `school` field. Until the backfill has run and strict mode
 * is on, untagged (existing) records count as the default school's, so no
 * existing data can disappear from view.
 */
const schoolCondition = (id, { legacy }) => (legacy ? { $in: [id, null] } : id);

const stamp = (doc, id) => {
  if (doc && typeof doc === "object") doc.school = id; // always overwrite: a payload can never choose its school
};

/**
 * Mongoose plugin: tags every record with its school and limits every read,
 * update, delete, count and aggregate to the active school. Does nothing when
 * TENANCY_ENABLED is not "true" or when no school is active (scripts, owner).
 */
function tenantScope(schema, options = {}) {
  const legacyOk = options.legacy !== false;
  // Untagged (existing) records are only visible to the default school, and only until strict mode.
  const cond = (id) => schoolCondition(id, { legacy: legacyOk && !tenancy.strict() && isDefaultSchool() });

  schema.add({
    school: { type: mongoose.Schema.Types.ObjectId, ref: "School", default: undefined, select: false, index: true },
  });

  schema.pre(QUERY_OPS, { query: true, document: false }, function scopeQuery() {
    const id = activeSchool();
    if (!id) return;
    this.where({ school: cond(id) }); // overrides any school the caller passed
    const upd = typeof this.getUpdate === "function" ? this.getUpdate() : null;
    if (upd && typeof upd === "object") {
      if (upd.$set) delete upd.$set.school;
      if (upd.$unset) delete upd.$unset.school;
      if (upd.$setOnInsert) delete upd.$setOnInsert.school;
      if (this.op === "replaceOne" || this.op === "findOneAndReplace") {
        upd.school = id;
      } else if (this.getOptions().upsert) {
        upd.$setOnInsert = { ...(upd.$setOnInsert || {}), school: id };
      }
      if (this.op !== "replaceOne" && this.op !== "findOneAndReplace") delete upd.school;
    }
  });

  schema.pre("save", function stampOnSave() {
    const id = activeSchool();
    if (id && this.isNew) this.school = id;
  });

  schema.pre("insertMany", function stampMany(next, docs) {
    const id = activeSchool();
    if (id) (Array.isArray(docs) ? docs : [docs]).forEach((d) => stamp(d, id));
    next();
  });

  schema.pre("bulkWrite", function scopeBulk(next, ops) {
    const id = activeSchool();
    if (!id || !Array.isArray(ops)) return next();
    const c = cond(id);
    for (const op of ops) {
      const [kind] = Object.keys(op);
      const body = op[kind];
      if (!body) continue;
      if (kind === "insertOne") stamp(body.document, id);
      else if (kind === "replaceOne") {
        body.filter = { ...(body.filter || {}), school: c };
        if (body.replacement) body.replacement.school = id;
      } else if (kind === "updateOne" || kind === "updateMany") {
        body.filter = { ...(body.filter || {}), school: c };
        const u = body.update;
        if (u && !Array.isArray(u)) {
          if (u.$set) delete u.$set.school;
          if (u.$unset) delete u.$unset.school;
          if (body.upsert) u.$setOnInsert = { ...(u.$setOnInsert || {}), school: id };
        }
      } else if (kind === "deleteOne" || kind === "deleteMany") {
        body.filter = { ...(body.filter || {}), school: c };
      }
    }
    next();
  });

  schema.pre("aggregate", function scopeAggregate() {
    const id = activeSchool();
    if (!id) return;
    const pipeline = this.pipeline();
    const first = pipeline[0] ? Object.keys(pipeline[0])[0] : "";
    if (["$geoNear", "$search", "$searchMeta", "$collStats", "$indexStats"].includes(first)) {
      // These must stay first; scope right after them.
      pipeline.splice(1, 0, { $match: { school: cond(id) } });
    } else {
      pipeline.unshift({ $match: { school: cond(id) } });
    }
  });
}

module.exports = tenantScope;
module.exports.activeSchool = activeSchool;
