"use strict";

const tenancy = require("../config/tenancy");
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

module.exports = { continueInSchool };
