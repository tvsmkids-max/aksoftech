"use strict";

// Pure rules for what an API key may read. No database access here, so it is easy to test.

const ENDPOINTS = Object.freeze([
  { id: "status", label: "School status", test: /^\/status\/?$/ },
  { id: "sessions", label: "Sessions", test: /^\/sessions\/?$/ },
  { id: "classes", label: "Class list", test: /^\/classes\/?$/ },
  { id: "class-attendance", label: "One class's attendance", test: /^\/classes\/[^/]+\/attendance\/?$/ },
  { id: "overview", label: "Daily school overview", test: /^\/overview\/?$/ },
  { id: "monthly-summary", label: "Monthly summary", test: /^\/monthly-summary\/?$/ },
  { id: "attendance", label: "Attendance records", test: /^\/attendance\/?$/ },
  { id: "student-attendance", label: "One student's attendance", test: /^\/students\/[^/]+\/attendance\/?$/ },
  { id: "exams", label: "Exam list", test: /^\/exams\/?$/ },
  { id: "exam-schedule", label: "Exam schedule", test: /^\/exams\/[^/]+\/schedule\/?$/ },
  { id: "exam-summary", label: "Class result summary", test: /^\/exams\/[^/]+\/summary\/?$/ },
  { id: "exam-marks", label: "Class marks", test: /^\/exams\/[^/]+\/marks\/?$/ },
  { id: "exam-toppers", label: "Toppers", test: /^\/exams\/toppers\/?$/ },
  { id: "student-exam-marks", label: "One student's marks", test: /^\/students\/[^/]+\/exam-marks\/?$/ },
]);
const ENDPOINT_IDS = ENDPOINTS.map((e) => e.id);
// Keys made before exam data existed have no scopes. They keep exactly what they could read then: attendance only.
const LEGACY_IDS = ENDPOINT_IDS.slice(0, 8);

// Aggregates that cover the whole school; not available to a key limited to some classes.
const SCHOOL_WIDE = new Set(["overview", "monthly-summary"]);
// Exam data that must name a class when the key is limited to some classes.
const NEEDS_CLASS = new Set(["attendance", "exam-summary", "exam-marks", "exam-toppers"]);

const endpointFor = (path) => {
  const hit = ENDPOINTS.find((e) => e.test.test(String(path || "")));
  return hit ? hit.id : null;
};

const deny = (statusCode, message) => ({ ok: false, statusCode, message });
const allow = { ok: true };

const ymd = (d) => d.toISOString().slice(0, 10);
const cutoffFor = (days, now = new Date()) => {
  const d = new Date(now.getTime() - days * 86400000);
  return ymd(d);
};

/**
 * Decide whether a request may go ahead.
 * policy: { scopes, allowedClassIds, hidePersonalDetails, maxPastDays }.
 * A key without `scopes` (older keys) may use every endpoint, so nothing that works today stops working.
 * May fill in req-like `query` (adds the earliest allowed date when the caller gave none).
 */
const checkRequest = (policy, endpointId, { params = {}, query = {} } = {}, now = new Date()) => {
  const p = policy || {};
  if (!endpointId) return deny(404, "Unknown endpoint.");

  const allowedIds = Array.isArray(p.scopes) && p.scopes.length > 0 ? p.scopes : LEGACY_IDS;
  if (!allowedIds.includes(endpointId)) {
    return deny(403, "This API key is not allowed to read this data.");
  }

  const classes = (p.allowedClassIds || []).map(String);
  if (classes.length > 0) {
    if (SCHOOL_WIDE.has(endpointId)) {
      return deny(403, "This API key is limited to some classes, so school-wide summaries are not available.");
    }
    if (endpointId === "class-attendance" && !classes.includes(String(params.classId))) {
      return deny(403, "This API key is not allowed to read that class.");
    }
    if (NEEDS_CLASS.has(endpointId)) {
      if (!query.classId) return deny(400, "classId is required for this API key.");
      if (!classes.includes(String(query.classId))) return deny(403, "This API key is not allowed to read that class.");
    }
  }

  if (p.hidePersonalDetails && endpointId === "attendance" && query.search) {
    return deny(400, "Searching by name is not available for this API key.");
  }

  if (p.maxPastDays > 0) {
    const cutoff = cutoffFor(p.maxPastDays, now);
    const tooOld = (d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}/.test(d) && d.slice(0, 10) < cutoff;
    const monthEnd = (y, m) => ymd(new Date(Date.UTC(Number(y), Number(m), 0)));
    const msg = `This API key can only read the last ${p.maxPastDays} days (from ${cutoff}).`;
    if (tooOld(query.date) || tooOld(query.from) || tooOld(query.to)) return deny(403, msg);
    if (query.year && query.month && /^\d+$/.test(String(query.year)) && /^\d+$/.test(String(query.month))) {
      if (monthEnd(query.year, query.month) < cutoff) return deny(403, msg);
    }
    if (endpointId === "attendance" || endpointId === "student-attendance") {
      const hasRange = query.date || query.from || (query.year && query.month);
      if (!hasRange) query.from = cutoff;
    }
  }
  return allow;
};

const PERSONAL_KEYS = ["fatherName"];

/** Remove student names and parent names anywhere in a response. Scholar numbers and counts stay. */
const stripPersonal = (value) => {
  if (Array.isArray(value)) return value.map(stripPersonal);
  if (value && typeof value === "object" && !(value instanceof Date)) {
    if (typeof value.toObject === "function") return stripPersonal(value.toObject());
    const isStudent = "scholarNumber" in value;
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (PERSONAL_KEYS.includes(k)) continue;
      if (isStudent && k === "name") continue;
      out[k] = stripPersonal(v);
    }
    return out;
  }
  return value;
};

/**
 * Shape a successful response for this key. Returns { data } or { deny } (e.g. a student of a class the key may not read).
 */
const shapeResponse = (policy, endpointId, data) => {
  const p = policy || {};
  const classes = (p.allowedClassIds || []).map(String);
  let out = data;

  if (classes.length > 0) {
    if (endpointId === "classes" && out && Array.isArray(out.classes)) {
      out = { ...out, classes: out.classes.filter((c) => classes.includes(String(c._id))) };
    }
    if (endpointId === "exam-schedule" && out && Array.isArray(out.schedule)) {
      out = { ...out, schedule: out.schedule.filter((c) => classes.includes(String(c.classId))) };
    }
    if (endpointId === "student-attendance" || endpointId === "student-exam-marks") {
      const cid = out && out.student && out.student.class && out.student.class.classId;
      if (!cid || !classes.includes(String(cid))) {
        return { deny: deny(403, "This API key is not allowed to read that student's class.") };
      }
    }
  }
  if (p.hidePersonalDetails) out = stripPersonal(out);
  return { data: out };
};

/** Per-key requests-per-minute limiter (in memory; each server process counts on its own). */
const createLimiter = () => {
  const hits = new Map();
  return {
    /** true = allowed. `limit` empty/0 = no per-key limit. */
    take(keyId, limit, now = Date.now()) {
      if (!limit || limit <= 0) return true;
      const id = String(keyId);
      const recent = (hits.get(id) || []).filter((t) => now - t < 60000);
      if (recent.length >= limit) {
        hits.set(id, recent);
        return false;
      }
      recent.push(now);
      hits.set(id, recent);
      return true;
    },
    reset: () => hits.clear(),
  };
};

/** Clean a policy object coming from an admin form. Invalid values are dropped, never trusted. */
const sanitizePolicy = (input = {}) => {
  const out = {};
  if (input.scopes !== undefined) {
    const list = Array.isArray(input.scopes) ? input.scopes.filter((s) => ENDPOINT_IDS.includes(s)) : [];
    out.scopes = [...new Set(list)];
  }
  if (input.hidePersonalDetails !== undefined) out.hidePersonalDetails = input.hidePersonalDetails === true;
  if (input.allowedClassIds !== undefined) {
    const list = Array.isArray(input.allowedClassIds) ? input.allowedClassIds : [];
    out.allowedClassIds = [...new Set(list.filter((x) => typeof x === "string" && /^[a-f\d]{24}$/i.test(x)))];
  }
  const num = (v, min, max) => {
    if (v === null || v === "" || v === undefined || v === false) return null;
    const n = Number(v);
    return Number.isInteger(n) && n >= min && n <= max ? n : undefined;
  };
  if (input.maxPastDays !== undefined) {
    const n = num(input.maxPastDays, 1, 3650);
    if (n === undefined) return { error: "Past days must be a whole number between 1 and 3650." };
    out.maxPastDays = n;
  }
  if (input.rateLimitPerMinute !== undefined) {
    const n = num(input.rateLimitPerMinute, 1, 6000);
    if (n === undefined) return { error: "Requests per minute must be a whole number between 1 and 6000." };
    out.rateLimitPerMinute = n;
  }
  return { policy: out };
};

module.exports = { ENDPOINTS, ENDPOINT_IDS, LEGACY_IDS, endpointFor, checkRequest, shapeResponse, stripPersonal, createLimiter, sanitizePolicy };
