"use strict";

const tenancy = require("../config/tenancy");
const { isOwnerCode } = require("../constants/ownerOrg");
const tenantContext = require("../utils/tenantContext");
const tenantService = require("../services/tenant.service");
const { sendResponse } = require("../utils/apiResponse");

/**
 * Continue the request inside a school. Used by entry points that are not a
 * normal login (external API keys, management links) so they too only ever see
 * their own school's data. No-op while multi-school mode is off.
 */
const continueInSchool = async (req, res, next, schoolId) => {
  if (!tenancy.enabled()) return next();
  let tenant;
  try {
    tenant = await tenantService.resolveForSchoolId(schoolId);
  } catch (err) {
    return sendResponse(res).error({ message: err.message, statusCode: err.statusCode || 403 });
  }
  req.school = tenant.school;
  return tenantContext.run(tenant.school._id, tenant.isDefault, () => next());
};

/**
 * Login screens: run the request inside the school named by the school code
 * (query `school` or body `schoolCode`). The account list and the login itself
 * then only ever see that school's users, so a user of school A can never sign
 * in through school B's code. No-op while multi-school mode is off.
 */
const continueInLoginSchool = async (req, res, next) => {
  if (!tenancy.enabled()) return next();
  const raw = (req.body && req.body.schoolCode) ?? req.query.school;
  if (raw !== undefined && typeof raw !== "string") {
    return sendResponse(res).error({ message: "School code not recognised", statusCode: 404 });
  }
  let tenant;
  try {
    tenant = await tenantService.resolveByCode(raw);
  } catch (err) {
    return sendResponse(res).error({ message: err.message, statusCode: err.statusCode || 404 });
  }
  req.school = tenant.school;
  return tenantContext.run(tenant.school._id, tenant.isDefault, () => next());
};

/**
 * The account list is only handed out once a school code has been supplied and
 * accepted. Works with multi-school mode on or off (off: the code must match the
 * default school's code).
 */
const requireSchoolCode = (req, res, next) => {
  const raw = req.query.school ?? req.body?.schoolCode;
  const code = typeof raw === "string" ? raw.trim().toUpperCase() : "";
  if (!code) {
    return sendResponse(res).error({ message: "Enter your school code to continue", statusCode: 400 });
  }
  // The platform-owner code is never a school, whatever the tenancy mode.
  if (isOwnerCode(code)) {
    return sendResponse(res).error({ message: "School code not recognised", statusCode: 404 });
  }
  if (!tenancy.enabled() && code !== tenancy.defaultSchoolCode()) {
    return sendResponse(res).error({ message: "School code not recognised", statusCode: 404 });
  }
  return next();
};

module.exports = { continueInSchool, continueInLoginSchool, requireSchoolCode };
