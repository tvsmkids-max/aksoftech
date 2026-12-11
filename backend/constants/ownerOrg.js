"use strict";

// The platform owner's organisation code on the unified login page. It is not a
// school: no School record exists for it, and it is rejected as a school code.
const OWNER_ORG_CODE = "AKSOFTECH";

const normalizeCode = (raw) => (typeof raw === "string" ? raw.trim().toUpperCase() : "");
const isOwnerCode = (raw) => normalizeCode(raw) === OWNER_ORG_CODE;

module.exports = { OWNER_ORG_CODE, normalizeCode, isOwnerCode };
