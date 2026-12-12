"use strict";
// Mongoose warns (and ignores the second definition) when a model declares the same index twice,
// e.g. `unique: true` on a field plus schema.index() on the same field. Keep every model clean.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");

process.env.MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:1/none";
process.env.JWT_SECRET = process.env.JWT_SECRET || "t";
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || "t2";

const walk = (d) =>
  fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? (e.name === "plugins" ? [] : walk(path.join(d, e.name))) : /\.model\.js$/.test(e.name) ? [path.join(d, e.name)] : [],
  );

test("no model declares the same index twice", () => {
  for (const f of walk(path.join(__dirname, "../models"))) require(f);
  const mongoose = require("mongoose");
  const dups = [];
  for (const [name, M] of Object.entries(mongoose.models)) {
    const seen = new Set();
    for (const [keys] of M.schema.indexes()) {
      const k = JSON.stringify(keys);
      if (seen.has(k)) dups.push(`${name} ${k}`);
      seen.add(k);
    }
  }
  assert.deepStrictEqual(dups, []);
});
