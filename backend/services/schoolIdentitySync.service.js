"use strict";

const tenantContext = require("../utils/tenantContext");
const tenantService = require("./tenant.service");
const School = require("../models/School.model");
const Settings = require("../models/Settings.model");
const { checkImageDataUrl } = require("../utils/imageData");
const logger = require("../utils/logger");

/**
 * A school's name, address, phone, email and logo live in two places: its School record (owner
 * panel, login page, printed documents) and its Settings (school's own Settings page, headers).
 * Whichever side is edited, the other is updated too so every screen shows the same details.
 * (School record field -> Settings field)
 */
const FIELD_MAP = { name: "schoolName", address: "address", phone: "phone", email: "email", logo: "schoolLogo" };

const has = (body, k) => body && body[k] !== undefined;

/** Owner edited a school: copy the changed shared fields into that school's Settings. */
const schoolToSettings = async (school, body) => {
  const set = {};
  for (const [schoolKey, settingsKey] of Object.entries(FIELD_MAP)) {
    if (has(body, schoolKey)) set[settingsKey] = school[schoolKey] ?? (schoolKey === "logo" ? null : "");
  }
  if (!Object.keys(set).length) return;
  const isDefault = school.code === require("../config/tenancy").defaultSchoolCode();
  await tenantContext.run(school._id, isDefault, async () => {
    const settings = await Settings.findOne();
    if (settings) {
      Object.assign(settings, set);
      await settings.save();
    } else {
      await Settings.create({ schoolName: school.name, ...set });
    }
  });
};

/** School admin edited Settings: copy the changed shared fields into the school's own record. */
const settingsToSchool = async (settings, body) => {
  const ctx = tenantContext.current();
  const schoolId = ctx && ctx.schoolId;
  if (!schoolId) return;
  const school = await School.findById(schoolId);
  if (!school) return;
  const before = school.name;
  const beforeLines = (school.nameLines || []).join(" ");
  let changed = false;
  for (const [schoolKey, settingsKey] of Object.entries(FIELD_MAP)) {
    if (!has(body, settingsKey)) continue;
    let value = settings[settingsKey];
    if (schoolKey === "logo") {
      try {
        value = value ? checkImageDataUrl(value, "Logo") : null;
      } catch {
        continue; // a logo the school record cannot hold (e.g. a web link) is left as it was
      }
    }
    if (schoolKey === "name" && !String(value || "").trim()) continue;
    if (school[schoolKey] !== value) {
      school[schoolKey] = value;
      changed = true;
    }
  }
  if (!changed) return;
  // Printed headers use the two name lines if set; follow a rename unless they are a custom split.
  if (school.name !== before && (!beforeLines || beforeLines === before)) school.nameLines = [];
  await school.save();
  tenantService.clearCache();
};

/** Never lets a sync problem fail the save the user just made. */
const safely = (fn) => async (...args) => {
  try {
    await fn(...args);
  } catch (e) {
    logger.warn(`[SchoolSync] ${e.message}`);
  }
};

module.exports = {
  schoolToSettings: safely(schoolToSettings),
  settingsToSchool: safely(settingsToSchool),
  FIELD_MAP,
};
