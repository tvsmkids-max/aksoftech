"use strict";

const fallback = require("../constants/schoolProfile");
const tenantContext = require("../utils/tenantContext");
const tenantService = require("./tenant.service");

/**
 * The school identity printed on official documents. It comes from the
 * school's own record (name, address, recognition, affiliation and UDISE
 * codes, logo); anything the record leaves empty falls back to the built-in
 * profile so documents never lose their header.
 */
const merge = (school, { withSignature = false } = {}) => {
  const s = school || {};
  const lines = Array.isArray(s.nameLines) && s.nameLines.length ? s.nameLines : s.name ? [s.name] : fallback.nameLines;
  return {
    nameLines: lines,
    address: s.address || fallback.address,
    recognition: s.recognition || fallback.recognition,
    diseCode: s.udiseCode || fallback.diseCode,
    affiliationCode: s.affiliationCode || fallback.affiliationCode || "",
    footer: s.footer || fallback.footer,
    phone: s.phone || "",
    email: s.email || "",
    logo: s.logo || null,
    ...(withSignature ? { principalSignature: s.principalSignature || null } : {}),
  };
};

const forRequest = async (opts) => {
  try {
    const ctx = tenantContext.current();
    const { school } = await tenantService.resolveForSchoolId(ctx && ctx.schoolId);
    return merge(school, opts);
  } catch {
    return merge(null, opts);
  }
};

module.exports = { forRequest, merge };
