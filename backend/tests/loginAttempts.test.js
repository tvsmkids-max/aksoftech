"use strict";
// A failed login must be able to bump the attempt counter (it is an aggregation-pipeline update,
// which Mongoose 9 only accepts with the updatePipeline option).
const test = require("node:test");
const assert = require("node:assert");
const mongoose = require("mongoose");
const User = require("../models/User.model");

test("failed-login counter is sent as a pipeline update with updatePipeline enabled", async () => {
  let seen;
  const fake = { _id: new mongoose.Types.ObjectId(), constructor: { updateOne: async (f, u, o) => { seen = { f, u, o }; } } };
  await User.schema.methods.incrementLoginAttempts.call(fake);
  assert.ok(Array.isArray(seen.u));
  assert.strictEqual(seen.o.updatePipeline, true);
});

test("Mongoose rejects a pipeline update without the flag and accepts it with the flag", () => {
  const id = new mongoose.Types.ObjectId();
  const pipeline = [{ $set: { loginAttempts: 1 } }];
  assert.throws(() => User.updateOne({ _id: id }, pipeline), /updatePipeline/);
  assert.doesNotThrow(() => User.updateOne({ _id: id }, pipeline, { updatePipeline: true }));
});
