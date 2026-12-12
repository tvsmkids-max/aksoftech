"use strict";

// Ids that come from a request must be plain 24-character ids before they reach a database
// query. Anything else (an object such as {"$ne": null}, an array, a number) is refused, so a
// caller can never change the meaning of a query.
const mongoose = require("mongoose");

const bad = (label) => Object.assign(new Error(`Invalid ${label}`), { statusCode: 400 });

/** One id → its string form. Empty/undefined passes through unchanged (callers check required-ness). */
const oid = (v, label = "id") => {
  if (v === undefined || v === null || v === "") return v;
  const s = typeof v === "string" ? v : v instanceof mongoose.Types.ObjectId ? v.toString() : null;
  if (s === null || !/^[0-9a-fA-F]{24}$/.test(s)) throw bad(label);
  return s;
};

/** A list of ids. Non-arrays pass through unchanged so the caller's own "select at least one" check still applies. */
const oidList = (v, label = "id") => (Array.isArray(v) ? v.map((x) => oid(x, label)) : v);

/** A plain string (never an object/array); trims. */
const text = (v, label = "value") => {
  if (v === undefined || v === null) return v;
  if (typeof v !== "string") throw bad(label);
  return v.trim();
};

module.exports = { oid, oidList, text };
