"use strict";

const School = require("../models/School.model");
const Student = require("../models/Student.model");
const User = require("../models/User.model");
const SchoolPayment = require("../models/SchoolPayment.model");
const OwnerAuditLog = require("../models/OwnerAuditLog.model");
const tenancy = require("../config/tenancy");
const tenantContext = require("../utils/tenantContext");
const { STUDENT_STATUS } = require("../constants/studentStatus");
const { subscriptionStatus } = require("./schoolBilling.service");

// Active students / users per school (untagged legacy records belong to the default school).
const countsBySchool = async (Model, match, defaultId) => {
  const rows = await tenantContext.runUnscoped(() => Model.aggregate([{ $match: match }, { $group: { _id: "$school", n: { $sum: 1 } } }]));
  const out = new Map();
  for (const r of rows) {
    const key = r._id ? String(r._id) : defaultId ? String(defaultId) : null;
    if (key) out.set(key, (out.get(key) || 0) + r.n);
  }
  return out;
};

class OwnerStatsService {
  async overview() {
    const schools = await School.find({}).select("code name status subscription").lean();
    const def = schools.find((s) => s.code === tenancy.defaultSchoolCode());
    const [students, users] = await Promise.all([
      countsBySchool(Student, { status: STUDENT_STATUS.ACTIVE }, def?._id),
      countsBySchool(User, { isActive: true }, def?._id),
    ]);
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const [month, total] = await Promise.all([
      SchoolPayment.aggregate([{ $match: { voided: false, date: { $gte: monthStart } } }, { $group: { _id: null, sum: { $sum: "$amount" } } }]),
      SchoolPayment.aggregate([{ $match: { voided: false } }, { $group: { _id: null, sum: { $sum: "$amount" } } }]),
    ]);

    const live = schools.filter((s) => s.status !== "archived");
    const states = live.map((s) => ({ s, v: subscriptionStatus(s.subscription, now) }));
    return {
      schools: { total: live.length, active: live.filter((s) => s.status === "active").length, suspended: live.filter((s) => s.status === "suspended").length },
      students: live.reduce((a, s) => a + (students.get(String(s._id)) || 0), 0),
      users: live.reduce((a, s) => a + (users.get(String(s._id)) || 0), 0),
      validity: {
        expiring: states.filter((x) => x.v.state === "expiring").length,
        expired: states.filter((x) => x.v.state === "expired").length,
      },
      revenue: { thisMonth: month[0]?.sum || 0, total: total[0]?.sum || 0 },
      // Per school, so the home list can show size and validity without extra calls.
      perSchool: Object.fromEntries(
        schools.map((s) => [String(s._id), { students: students.get(String(s._id)) || 0, users: users.get(String(s._id)) || 0, validity: subscriptionStatus(s.subscription, now) }]),
      ),
    };
  }

  async activity({ schoolId, limit = 100 } = {}) {
    const filter = schoolId ? { target: schoolId } : {};
    const rows = await OwnerAuditLog.find(filter).sort({ createdAt: -1 }).limit(Math.min(Number(limit) || 100, 300)).lean();
    return rows;
  }
}

module.exports = new OwnerStatsService();
