"use strict";

const { isOwnerCode } = require("../constants/ownerOrg");

const School = require("../models/School.model");
const tenancy = require("../config/tenancy");

const TTL_MS = 30 * 1000;
const cache = new Map(); // key -> { at, school }

const fail = (message, statusCode) => Object.assign(new Error(message), { statusCode });

const cached = async (key, load) => {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.school;
  const school = await load();
  // Misses are not remembered: a school created a moment ago must be recognised straight away.
  if (school) cache.set(key, { at: Date.now(), school });
  return school;
};

/** Which school's data may this logged-in user see? Users with no school tag belong to the default school. */
const resolveForUser = async (user) => resolveForSchoolId(user && user.school);

/** Same, from a bare school id (API keys, management links). No id = the default school. */
const resolveForSchoolId = async (schoolId) => {
  const defaultCode = tenancy.defaultSchoolCode();
  const userSchoolId = schoolId ? String(schoolId) : null;
  const school = userSchoolId
    ? await cached(`id:${userSchoolId}`, () => School.findById(userSchoolId).lean())
    : await cached(`code:${defaultCode}`, () => School.findOne({ code: defaultCode }).lean());
  if (!school) throw fail("This school is not set up yet. Please contact support.", 503);
  if (school.status !== "active") throw fail(school.status === "archived" ? "This school is no longer active. Please contact support." : "This school's access is suspended. Please contact support.", 403);
  assertValid(school);
  return { school, isDefault: school.code === defaultCode };
};

/** Resolve a school login code. No code = the default school (keeps existing bookmarks and installed apps working). */
const resolveByCode = async (rawCode) => {
  const code = rawCode === undefined || rawCode === null || rawCode === "" ? tenancy.defaultSchoolCode() : String(rawCode).trim().toUpperCase();
  if (!/^[A-Z0-9]{2,12}$/.test(code) || isOwnerCode(code)) throw fail("School code not recognised", 404);
  const school = await cached(`code:${code}`, () => School.findOne({ code }).lean());
  if (!school) throw fail("School code not recognised", 404);
  if (school.status !== "active") throw fail(school.status === "archived" ? "This school is no longer active. Please contact support." : "This school's access is suspended. Please contact support.", 403);
  assertValid(school);
  return { school, isDefault: school.code === tenancy.defaultSchoolCode() };
};

/** Public identity of a school (login page header). Nothing private. */
const publicInfo = async (rawCode) => {
  const { school } = await resolveByCode(rawCode);
  return { code: school.code, name: school.name, nameLines: school.nameLines || [], logo: school.logo || null };
};

/** Sign-in is refused after expiry only for schools whose owner switched "block after expiry" on. */
const assertValid = (school) => {
  const sub = school.subscription;
  if (!sub || !sub.enforce || !sub.expiryDate) return;
  const end = new Date(sub.expiryDate);
  end.setHours(23, 59, 59, 999);
  if (end.getTime() < Date.now()) throw fail("This school's subscription has expired. Please contact support to renew.", 403);
};

const clearCache = () => cache.clear();

module.exports = { resolveForUser, resolveForSchoolId, resolveByCode, publicInfo, clearCache };
