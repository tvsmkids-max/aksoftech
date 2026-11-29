"use strict";

// Multi-school switches. Read at call time (not import time) so they can be
// flipped per process and in tests.
//   TENANCY_ENABLED=true  -> every request is limited to its own school's data.
//                            OFF (default) = the app behaves exactly as before.
//   TENANCY_STRICT=true   -> records without a school tag are no longer treated
//                            as the default school's. Turn on only after the
//                            backfill script has been applied and verified.
const flag = (v) => String(process.env[v] || "").toLowerCase() === "true";

module.exports = {
  enabled: () => flag("TENANCY_ENABLED"),
  strict: () => flag("TENANCY_STRICT"),
  defaultSchoolCode: () => String(process.env.DEFAULT_SCHOOL_CODE || "TVSM").toUpperCase(),
};
