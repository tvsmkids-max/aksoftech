"use strict";

// Makes three "must be unique" rules per-school instead of global, so two schools
// can use the same session name (e.g. 2026-27), employee ID or subject name.
//   node scripts/tenancyIndexes.js              dry run: shows what exists
//   node scripts/tenancyIndexes.js --apply      creates the new per-school indexes (keeps the old ones)
//   node scripts/tenancyIndexes.js --apply --drop-old   then removes the old global ones
// Only index definitions change; no record is touched. Run the backfill first.
require("dotenv").config({ path: require("path").join(__dirname, "../.env") });
const mongoose = require("mongoose");
const env = require("../config/env");

const apply = process.argv.includes("--apply");
const dropOld = process.argv.includes("--drop-old");
const TARGETS = [
  { model: "../models/AcademicSession.model", old: "name_1", fresh: "name_1_school_1" },
  { model: "../models/Teacher.model", old: "employeeId_1", fresh: "employeeId_1_school_1" },
  { model: "../models/exam/ExamSubject.model", old: "nameKey_1", fresh: "nameKey_1_school_1" },
];

(async () => {
  await mongoose.connect(env.MONGODB_URI);
  for (const t of TARGETS) {
    const Model = require(t.model);
    const idx = await Model.collection.indexes().catch(() => []);
    const names = idx.map((i) => i.name);
    const hasOld = names.includes(t.old);
    let hasNew = names.includes(t.fresh);
    console.log(`${Model.modelName}: old global index ${hasOld ? "present" : "absent"}, per-school index ${hasNew ? "present" : "absent"}`);
    if (!apply) continue;
    if (!hasNew) {
      await Model.createIndexes();
      hasNew = (await Model.collection.indexes()).some((i) => i.name === t.fresh);
      console.log(`  created per-school index: ${hasNew}`);
    }
    if (dropOld && hasOld) {
      if (!hasNew) {
        console.log("  NOT dropping the old index: the per-school one is missing");
        continue;
      }
      await Model.collection.dropIndex(t.old);
      console.log("  dropped old global index");
    }
  }
  if (!apply) console.log("\nNothing was changed. Use --apply (and --drop-old once schools are added).");
})()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
