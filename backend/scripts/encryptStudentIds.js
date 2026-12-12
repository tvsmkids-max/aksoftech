"use strict";

// Encrypts the sensitive student identifiers (Aadhaar, PEN, Samagra ID, APAAR ID) that were saved
// in plain text before encryption existed. Only those four fields are touched, only on records
// that still hold a plain value, and each value is read back and checked before the next one.
// Safe to re-run: already-encrypted values are skipped.
//
//   node scripts/encryptStudentIds.js            dry run: counts only, writes nothing
//   node scripts/encryptStudentIds.js --apply    encrypts
//   node scripts/encryptStudentIds.js --rotate   (with --apply) re-encrypts values that were
//                                                encrypted with DATA_ENCRYPTION_KEY_PREVIOUS
//
// Needs DATA_ENCRYPTION_KEY. Take a full backup first, and keep a copy of the key somewhere
// safe and separate: without it the numbers cannot be read again.
require("dotenv").config({ path: require("path").join(__dirname, "../.env") });
const mongoose = require("mongoose");
const env = require("../config/env");
const Student = require("../models/Student.model");
const { encrypt, decrypt, isEncrypted, hasKey } = require("../utils/fieldCrypto");

const FIELDS = ["aadharNumber", "penNumber", "samagraId", "apaarId"];
const apply = process.argv.includes("--apply");
const rotate = process.argv.includes("--rotate");

(async () => {
  if (!hasKey()) throw new Error("DATA_ENCRYPTION_KEY is not set (32 bytes, base64 or 64 hex characters).");
  await mongoose.connect(env.MONGODB_URI);
  const col = Student.collection; // native: bypasses model hooks and school scoping on purpose
  const total = await col.countDocuments({});
  console.log(`${apply ? "APPLY" : "DRY RUN"}${rotate ? " (rotate)" : ""}: ${total} student records\n`);

  const stats = Object.fromEntries(FIELDS.map((f) => [f, { plain: 0, encrypted: 0, empty: 0, done: 0, failed: 0 }]));
  const cursor = col.find({}, { projection: Object.fromEntries(FIELDS.map((f) => [f, 1])) });
  for await (const doc of cursor) {
    const $set = {};
    for (const f of FIELDS) {
      const v = doc[f];
      const st = stats[f];
      if (v === undefined || v === null || v === "") { st.empty++; continue; }
      if (isEncrypted(v)) {
        st.encrypted++;
        if (rotate) {
          const plain = decrypt(v);
          if (plain === null) { st.failed++; continue; }
          $set[f] = encrypt(plain);
        }
        continue;
      }
      st.plain++;
      $set[f] = encrypt(String(v).trim());
    }
    if (!apply || Object.keys($set).length === 0) continue;
    // Verify before writing: every new value must decrypt back to what it replaces.
    let ok = true;
    for (const f of Object.keys($set)) {
      const expected = isEncrypted(doc[f]) ? decrypt(doc[f]) : String(doc[f]).trim();
      if (decrypt($set[f]) !== expected) ok = false;
    }
    if (!ok) { for (const f of Object.keys($set)) stats[f].failed++; continue; }
    await col.updateOne({ _id: doc._id }, { $set });
    for (const f of Object.keys($set)) stats[f].done++;
  }

  for (const f of FIELDS) {
    const s = stats[f];
    console.log(`${f.padEnd(13)} plain ${String(s.plain).padStart(6)} | already encrypted ${String(s.encrypted).padStart(6)} | empty ${String(s.empty).padStart(6)}${apply ? ` | encrypted now ${s.done} | failed ${s.failed}` : ""}`);
  }
  if (!apply) console.log("\nNothing was written. Re-run with --apply to encrypt.");
  await mongoose.disconnect();
})().catch((e) => { console.error(e.message); process.exit(1); });
