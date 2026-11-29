"use strict";

// Tags every existing record with the default school (code TVSM) so each school's
// data can be told apart. ADDITIVE ONLY: it sets one new field (`school`) on records
// that don't have it yet. No record is deleted and no other field is touched.
// Safe to re-run: records already tagged are skipped.
//
//   node scripts/tenancyBackfill.js            dry run: counts only, writes nothing
//   node scripts/tenancyBackfill.js --apply    does it, then verifies counts
//
// Take a full backup first (see README / Backup page).
require("dotenv").config({ path: require("path").join(__dirname, "../.env") });
const mongoose = require("mongoose");
const env = require("../config/env");
const tenancy = require("../config/tenancy");
const School = require("../models/School.model");
const MODELS = require("../constants/tenantModels");

const apply = process.argv.includes("--apply");

(async () => {
  await mongoose.connect(env.MONGODB_URI);
  const code = tenancy.defaultSchoolCode();
  const school = await School.findOne({ code }).lean();
  if (!school) throw new Error(`School ${code} not found. Run scripts/seedFirstSchool.js --apply first.`);
  console.log(`${apply ? "APPLY" : "DRY RUN"}: tagging untagged records with school ${school.code} (${school.name})\n`);

  const plan = [];
  for (const name of MODELS) {
    const Model = require(name.includes("/") ? `../models/${name}.model` : `../models/${name}.model`);
    const col = Model.collection; // native collection: bypasses model hooks on purpose
    const total = await col.countDocuments({});
    const untagged = await col.countDocuments({ school: { $exists: false } });
    const tagged = await col.countDocuments({ school: school._id });
    const other = total - untagged - tagged;
    plan.push({ name: Model.modelName, col, total, untagged, tagged, other });
    console.log(`${Model.modelName.padEnd(22)} total ${String(total).padStart(7)} | untagged ${String(untagged).padStart(7)} | already ${school.code} ${String(tagged).padStart(7)} | other school ${other}`);
  }

  if (!apply) {
    console.log("\nNothing was changed. Re-run with --apply to tag the untagged records.");
    return;
  }

  let failed = false;
  for (const p of plan) {
    if (p.untagged === 0) continue;
    const res = await p.col.updateMany({ school: { $exists: false } }, { $set: { school: school._id } });
    const totalAfter = await p.col.countDocuments({});
    const leftover = await p.col.countDocuments({ school: { $exists: false } });
    const ok = totalAfter === p.total && leftover === 0 && res.modifiedCount === p.untagged;
    if (!ok) failed = true;
    console.log(`${ok ? "OK " : "CHECK"} ${p.name}: tagged ${res.modifiedCount}/${p.untagged}, total ${p.total} -> ${totalAfter}, still untagged ${leftover}`);
  }
  console.log(failed ? "\nSome collections need a look (see CHECK lines). Nothing was deleted." : "\nAll records tagged. Totals unchanged.");
})()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
