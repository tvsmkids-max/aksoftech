"use strict";

const fallback = require("../constants/schoolProfile");
const tenantContext = require("../utils/tenantContext");
const tenantService = require("./tenant.service");
const School = require("../models/School.model");
const { checkImageDataUrl } = require("../utils/imageData");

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

/**
 * An admin replaces their own school's logo and/or principal signature.
 * Only these two images can be changed here; "" removes one.
 */
const updateImages = async (body, userId) => {
  const ctx = tenantContext.current();
  const { school } = await tenantService.resolveForSchoolId(ctx && ctx.schoolId);
  if (!school || !school._id) {
    throw Object.assign(new Error("No school record found to save the images on"), { statusCode: 409 });
  }
  const set = {};
  if (body.logo !== undefined) set.logo = checkImageDataUrl(body.logo, "Logo");
  if (body.principalSignature !== undefined) {
    set.principalSignature = checkImageDataUrl(body.principalSignature, "Signature");
  }
  if (!Object.keys(set).length) {
    throw Object.assign(new Error("Nothing to update"), { statusCode: 400 });
  }
  set.updatedBy = userId;
  await School.updateOne({ _id: school._id }, { $set: set });
  // The tenant lookup is cached; drop it so the new image is served straight away.
  tenantService.clearCache();
  return forRequest({ withSignature: true });
};

module.exports = { forRequest, merge, updateImages };
