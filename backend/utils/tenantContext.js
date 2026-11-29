"use strict";

const { AsyncLocalStorage } = require("node:async_hooks");

// Holds the school of the request being served, for the lifetime of that
// request's async work. Models read it to scope every query automatically.
const storage = new AsyncLocalStorage();

module.exports = {
  /**
   * Run fn with `schoolId` (a mongoose ObjectId) as the active school.
   * isDefault: this is the default school (the one whose untagged legacy
   * records are still visible until strict mode is on).
   */
  run: (schoolId, isDefault, fn) => storage.run({ schoolId, isDefault: !!isDefault }, fn),
  /** Run fn with NO school scoping (owner tools, migrations, login lookups). */
  runUnscoped: (fn) => storage.run({ schoolId: null, unscoped: true }, fn),
  current: () => storage.getStore() || null,
};
