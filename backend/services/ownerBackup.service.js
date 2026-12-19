"use strict";

// Platform-owner backups: one school at a time, or every school in one file.
// Reuses the school backup engine (same file format, checksum and restore rules)
// by running it inside that school's tenant context, so a school's file can never
// contain another school's records.

const School = require("../models/School.model");
const SchoolPayment = require("../models/SchoolPayment.model");
const PlatformAnnouncement = require("../models/PlatformAnnouncement.model");
const OwnerAuditLog = require("../models/OwnerAuditLog.model");
const backupService = require("./backup.service");
const tenancy = require("../config/tenancy");
const tenantContext = require("../utils/tenantContext");
const logger = require("../utils/logger");

const fail = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const SYSTEM_KIND = "AKSOFTECH-SYSTEM-BACKUP";

const asActor = (owner) => ({ _id: owner._id, name: `Platform owner (${owner.username})`, role: "admin" });

const audit = async (owner, action, school, text) => {
  try {
    await OwnerAuditLog.create({ actor: owner._id, actorUsername: owner.username, action, target: school?._id || owner._id, targetUsername: text || school?.name || "all schools", details: school ? `School ${school.code}` : "All schools" });
  } catch (err) {
    logger.error(`Failed to write owner audit log: ${err.message}`);
  }
};

class OwnerBackupService {
  async _school(id) {
    const s = await School.findById(id).lean();
    if (!s) throw fail("School not found", 404);
    return s;
  }

  /** Run fn with only this school's data visible. */
  async inSchool(school, fn) {
    const isDefault = school.code === tenancy.defaultSchoolCode();
    // With multi-school mode off nothing is tagged per school: a "school" backup would hold everything.
    if (!tenancy.enabled() && !isDefault) throw fail("Multi-school mode is off, so only the default school can be backed up on its own", 409);
    return tenantContext.run(school._id, isDefault, fn);
  }

  filenameFor(school, when = new Date()) {
    const stamp = when.toISOString().slice(0, 16).replace("T", "_").replace(":", "-");
    return `backup_${school.code}_${stamp}.json`;
  }

  async stats(schoolId) {
    const school = await this._school(schoolId);
    return this.inSchool(school, () => backupService.getBackupStats());
  }

  /** Stream one school's backup file through write(text). */
  async streamSchool(owner, schoolId, write) {
    const school = await this._school(schoolId);
    const meta = await this.inSchool(school, () => backupService.streamBackup(asActor(owner), null, write));
    await audit(owner, "SCHOOL_BACKUP_DOWNLOADED", school, `${meta.totalDocuments} records`);
    return { school, meta };
  }

  _assertFileIsForSchool(backup, school) {
    const code = backup?.data?.schoolProfile?.[0]?.code;
    if (!code) throw fail("This backup file does not say which school it belongs to, so it cannot be restored here", 400);
    if (String(code).toUpperCase() !== school.code) {
      throw fail(`This file is a backup of school ${code}, not ${school.code}. Restore it from the right school.`, 400);
    }
  }

  async validate(schoolId, backup) {
    const school = await this._school(schoolId);
    this._assertFileIsForSchool(backup, school);
    return this.inSchool(school, () => backupService.validateBackup(backup));
  }

  async restore(owner, schoolId, { backup, collections, overwrite, confirm }) {
    if (confirm !== "RESTORE") throw fail('Type "RESTORE" to confirm the restore');
    if (!backup) throw fail("Backup data is required");
    const school = await this._school(schoolId);
    this._assertFileIsForSchool(backup, school);
    const result = await this.inSchool(school, () =>
      backupService.restoreBackup(backup, { collections, overwrite: overwrite === true }, asActor(owner), null),
    );
    await audit(owner, "SCHOOL_DATA_RESTORED", school, `${result.totalInserted} added, ${result.totalReplaced} repaired`);
    return result;
  }

  /** Whole platform in one file: every school's backup plus payments and announcements. */
  async streamSystem(owner, write) {
    const schools = await School.find({}).sort({ code: 1 }).lean();
    const [payments, announcements] = await Promise.all([SchoolPayment.find({}).lean(), PlatformAnnouncement.find({}).lean()]);
    const header = { kind: SYSTEM_KIND, version: 1, createdAt: new Date().toISOString(), createdBy: owner.username, schoolCount: schools.length };
    await write(`${JSON.stringify(header).slice(0, -1)},"platform":${JSON.stringify({ payments, announcements })},"schools":[`);
    let first = true;
    const report = [];
    for (const school of schools) {
      await write(`${first ? "" : ","}{"code":${JSON.stringify(school.code)},"name":${JSON.stringify(school.name)},"backup":`);
      first = false;
      try {
        const meta = await this.inSchool(school, () => backupService.streamBackup(asActor(owner), null, write));
        report.push({ code: school.code, records: meta.totalDocuments });
      } catch (err) {
        // The file is already partly written: stop it so it can never pass for a complete backup.
        logger.error(`[SystemBackup] ${school.code}: ${err.message}`);
        throw err;
      }
      await write("}");
    }
    await write("]}");
    await audit(owner, "SYSTEM_BACKUP_DOWNLOADED", null, `${schools.length} schools, ${report.reduce((a, r) => a + r.records, 0)} records`);
    return report;
  }

  /** Payments and announcements from a system backup: only records that are missing are added. */
  async restorePlatform(owner, { payments = [], announcements = [], confirm }) {
    if (confirm !== "RESTORE") throw fail('Type "RESTORE" to confirm the restore');
    if (!Array.isArray(payments) || !Array.isArray(announcements)) throw fail("Invalid platform data");
    const upsert = async (Model, rows) => {
      let added = 0;
      for (const row of rows) {
        if (!row || !row._id) continue;
        const r = await Model.updateOne({ _id: row._id }, { $setOnInsert: row }, { upsert: true, strict: false });
        if (r.upsertedCount) added += 1;
      }
      return added;
    };
    const out = { payments: await upsert(SchoolPayment, payments), announcements: await upsert(PlatformAnnouncement, announcements) };
    await audit(owner, "SCHOOL_DATA_RESTORED", null, `platform records: ${out.payments} payments, ${out.announcements} announcements added`);
    return out;
  }
}

module.exports = new OwnerBackupService();
module.exports.SYSTEM_KIND = SYSTEM_KIND;
