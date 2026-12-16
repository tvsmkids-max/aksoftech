"use strict";

const mongoose = require("mongoose");
const logger = require("../utils/logger");

// All models that get backed up
const Student = require("../models/Student.model");
const Class = require("../models/Class.model");
const Teacher = require("../models/Teacher.model");
const Attendance = require("../models/Attendance.model");
const Holiday = require("../models/Holiday.model");
const AcademicSession = require("../models/AcademicSession.model");
const Settings = require("../models/Settings.model");
const User = require("../models/User.model");
const ActivityLog = require("../models/ActivityLog.model");
const Exam = require("../models/exam/Exam.model");
const ExamClassConfig = require("../models/exam/ExamClassConfig.model");
const ExamAuditLog = require("../models/exam/ExamAuditLog.model");
const ExamMarks = require("../models/exam/ExamMarks.model");
const ExamMarksSubmission = require("../models/exam/ExamMarksSubmission.model");
const ExamResult = require("../models/exam/ExamResult.model");
const ExamReportCardMeta = require("../models/exam/ExamReportCardMeta.model");
const ExamRankApproval = require("../models/exam/ExamRankApproval.model");
const ExamShiftBackup = require("../models/exam/ExamShiftBackup.model");
const ExamRollNumber = require("../models/exam/ExamRollNumber.model");
const ExamSubject = require("../models/exam/ExamSubject.model");
const ExamTimetableEntry = require("../models/exam/ExamTimetableEntry.model");

const crypto = require("crypto");
const School = require("../models/School.model");
const tenancy = require("../config/tenancy");
const tenantContext = require("../utils/tenantContext");
const { createAuditLog } = require("../middlewares/audit.middleware");

const throwError = (message, statusCode = 400) => {
  throw Object.assign(new Error(message), { statusCode });
};

const BACKUP_VERSION = "1.0.0";

// Models config for backup/restore (ordered by dependency)
const BACKUP_MODELS = [
  { name: "users", label: "Login accounts", group: "Accounts", model: User, includeInRestore: false },
  { name: "settings", label: "School settings", group: "School", model: Settings, includeInRestore: true },
  { name: "academicSessions", label: "Academic sessions", group: "School", model: AcademicSession, includeInRestore: true },
  { name: "classes", label: "Classes", group: "School", model: Class, includeInRestore: true },
  { name: "teachers", label: "Teachers", group: "People", model: Teacher, includeInRestore: true },
  { name: "students", label: "Students", group: "People", model: Student, includeInRestore: true },
  { name: "attendance", label: "Attendance records", group: "Attendance", model: Attendance, includeInRestore: true },
  { name: "holidays", label: "Holidays", group: "Attendance", model: Holiday, includeInRestore: true },
  { name: "exams", label: "Exams", group: "Exams", model: Exam, includeInRestore: true },
  { name: "examClassConfigs", label: "Exam class setup", group: "Exams", model: ExamClassConfig, includeInRestore: true },
  { name: "examTimetableEntries", label: "Exam timetable", group: "Exams", model: ExamTimetableEntry, includeInRestore: true },
  { name: "examRollNumbers", label: "Exam roll numbers", group: "Exams", model: ExamRollNumber, includeInRestore: true },
  { name: "examSubjects", label: "Exam subjects", group: "Exams", model: ExamSubject, includeInRestore: true },
  { name: "examMarks", label: "Exam marks", group: "Exams", model: ExamMarks, includeInRestore: true },
  { name: "examMarksSubmissions", label: "Marks submissions & locks", group: "Exams", model: ExamMarksSubmission, includeInRestore: true },
  { name: "examResults", label: "Calculated results", group: "Exams", model: ExamResult, includeInRestore: true },
  { name: "examReportCardMeta", label: "Report card remarks", group: "Exams", model: ExamReportCardMeta, includeInRestore: true },
  { name: "examRankApprovals", label: "Rank approvals", group: "Exams", model: ExamRankApproval, includeInRestore: true },
  { name: "examShiftBackups", label: "Shift marks backups", group: "Exams", model: ExamShiftBackup, includeInRestore: true },
  // Append-only audit trail (no TTL, unlike activityLogs): kept in backups.
  { name: "examAuditLogs", label: "Exam audit trail", group: "Exams", model: ExamAuditLog, includeInRestore: true },
  { name: "activityLogs", label: "Activity logs", group: "System", model: ActivityLog, includeInRestore: false },
];

class BackupService {
  async createBackup(user, req) {
    try {
      logger.info(`[Backup] Started by ${user.name}`);
      const startTime = Date.now();

      const data = {};
      const stats = {};

      // A collection that cannot be read must stop the backup: a file that is
      // silently missing data would look complete and fail only on restore day.
      for (const config of BACKUP_MODELS) {
        const docs = await config.model.find({}).lean();
        data[config.name] = docs;
        stats[config.name] = docs.length;
      }
      data.schoolProfile = await this._schoolProfile();
      stats.schoolProfile = data.schoolProfile.length;

      const totalDocs = Object.values(stats).reduce((sum, n) => sum + n, 0);
      const durationMs = Date.now() - startTime;
      // Re-computed on validate: proves the file was not cut short or edited.
      const checksum = this.checksum(data);

      const backup = {
        metadata: {
          version: BACKUP_VERSION,
          createdAt: new Date().toISOString(),
          createdBy: {
            id: user._id,
            name: user.name,
            role: user.role,
          },
          schoolInfo: await this._getSchoolInfo(),
          stats,
          checksum,
          totalDocuments: totalDocs,
          durationMs,
          source: "TVSMNEPA-Backup-v1",
        },
        data,
      };

      await createAuditLog({
        user,
        action: "BACKUP",
        module: "System",
        description: `Created backup with ${totalDocs} documents across ${Object.keys(stats).length} collections (checksum ${checksum.slice(0, 12)})`,
        resourceType: "Backup",
        after: { stats, totalDocs, durationMs },
        req,
      });

      await this._updateLastBackupTime();

      logger.info(
        `[Backup] ✅ Complete — ${totalDocs} docs in ${durationMs}ms`,
      );

      return backup;
    } catch (error) {
      logger.error(`[Backup] Failed: ${error.message}`);
      throwError(`Backup failed: ${error.message}`, 500);
    }
  }

  /**
   * Same backup file as createBackup(), but written piece by piece so the server
   * never holds the whole database (or a second copy as text) in memory.
   * The "data" part is written first, with the checksum computed on the fly over
   * exactly those bytes; "metadata" (which carries the checksum) follows.
   * `write(text)` may return a promise (used to wait when the network is slow).
   */
  async streamBackup(user, req, write) {
    try {
      logger.info(`[Backup] Streaming started by ${user.name}`);
      const startTime = Date.now();
      const hash = crypto.createHash("sha256");
      const stats = {};
      const out = async (text) => {
        hash.update(text);
        await write(text);
      };

      await write('{"data":');
      await out("{");
      const sections = [
        ...BACKUP_MODELS.map((c) => ({ name: c.name, iterate: () => c.model.find({}).lean().cursor() })),
        { name: "schoolProfile", iterate: async function* () { for (const d of await this._schoolProfile()) yield d; }.bind(this) },
      ];
      let firstSection = true;
      for (const section of sections) {
        await out(`${firstSection ? "" : ","}${JSON.stringify(section.name)}:[`);
        firstSection = false;
        let count = 0;
        // A collection that cannot be read must stop the backup (see createBackup).
        for await (const doc of section.iterate()) {
          await out(`${count ? "," : ""}${JSON.stringify(doc)}`);
          count += 1;
        }
        await out("]");
        stats[section.name] = count;
      }
      await out("}");

      const totalDocs = Object.values(stats).reduce((sum, n) => sum + n, 0);
      const durationMs = Date.now() - startTime;
      const checksum = hash.digest("hex");
      const metadata = {
        version: BACKUP_VERSION,
        createdAt: new Date().toISOString(),
        createdBy: { id: user._id, name: user.name, role: user.role },
        schoolInfo: await this._getSchoolInfo(),
        stats,
        checksum,
        totalDocuments: totalDocs,
        durationMs,
        source: "TVSMNEPA-Backup-v1",
      };
      await write(`,"metadata":${JSON.stringify(metadata)}}`);

      await createAuditLog({
        user,
        action: "BACKUP",
        module: "System",
        description: `Created backup with ${totalDocs} documents across ${Object.keys(stats).length} collections (checksum ${checksum.slice(0, 12)})`,
        resourceType: "Backup",
        after: { stats, totalDocs, durationMs },
        req,
      });
      await this._updateLastBackupTime();
      logger.info(`[Backup] ✅ Streamed — ${totalDocs} docs in ${durationMs}ms`);
      return metadata;
    } catch (error) {
      logger.error(`[Backup] Stream failed: ${error.message}`);
      throw error;
    }
  }

  /** Quick document counts (for the download header and the pre-flight check). */
  async countForHeader() {
    let total = 0;
    for (const config of BACKUP_MODELS) total += await config.model.countDocuments({});
    return total + (await this._schoolProfile()).length;
  }

  checksum(data) {
    return crypto.createHash("sha256").update(JSON.stringify(data)).digest("hex");
  }

  /** The active school's profile (logo, signature, codes), as a one-item list. */
  async _schoolProfile() {
    const ctx = tenantContext.current();
    const filter = tenancy.enabled() && ctx?.schoolId ? { _id: ctx.schoolId } : { code: tenancy.defaultSchoolCode() };
    const school = await School.findOne(filter).lean();
    return school ? [school] : [];
  }

  async getBackupStats() {
    const stats = {};
    const collections = [];
    let total = 0;

    for (const config of BACKUP_MODELS) {
      const count = await config.model.countDocuments();
      stats[config.name] = count;
      total += count;
      collections.push({
        key: config.name,
        label: config.label,
        group: config.group,
        count,
        restorable: config.includeInRestore,
      });
    }
    const profile = (await this._schoolProfile()).length;
    stats.schoolProfile = profile;
    total += profile;
    collections.push({ key: "schoolProfile", label: "School profile (logo, signature, codes)", group: "School", count: profile, restorable: true });

    const settings = await Settings.getSettings().catch(() => null);

    return {
      stats,
      collections,
      total,
      lastBackupAt: settings?.lastBackupAt || null,
      daysSinceLastBackup: settings?.lastBackupAt
        ? Math.floor((Date.now() - new Date(settings.lastBackupAt).getTime()) / (1000 * 60 * 60 * 24))
        : null,
    };
  }

  async validateBackup(backupData) {
    if (!backupData || typeof backupData !== "object") {
      throwError("Invalid backup file format", 400);
    }

    if (!backupData.metadata || !backupData.data) {
      throwError("Missing required backup sections (metadata, data)", 400);
    }

    if (!backupData.metadata.version) {
      throwError("Backup version missing", 400);
    }

    const backupMajor = backupData.metadata.version.split(".")[0];
    const currentMajor = BACKUP_VERSION.split(".")[0];

    if (backupMajor !== currentMajor) {
      throwError(
        `Backup version mismatch. File: v${backupData.metadata.version}, Expected: v${BACKUP_VERSION}`,
        400,
      );
    }

    if (backupData.metadata.source !== "TVSMNEPA-Backup-v1") {
      throwError("Backup file is not from TVSMNEPA system", 400);
    }

    const issues = [];
    const stats = backupData.metadata.stats || {};
    for (const [name, expected] of Object.entries(stats)) {
      const got = backupData.data[name]?.length ?? 0;
      if (got !== expected) issues.push(`${name} has ${got} records but the backup says ${expected}`);
    }
    if (backupData.metadata.checksum && this.checksum(backupData.data) !== backupData.metadata.checksum) {
      issues.push("the file was changed or is incomplete (checksum does not match)");
    }
    for (const config of BACKUP_MODELS) {
      if (config.includeInRestore && backupData.data[config.name]) {
        if (!Array.isArray(backupData.data[config.name])) {
          issues.push(`${config.name} is not an array`);
        }
      }
    }

    if (issues.length > 0) {
      throwError(`Backup validation failed: ${issues.join(", ")}`, 400);
    }

    return {
      valid: true,
      metadata: backupData.metadata,
      verified: !!backupData.metadata.checksum,
      preview: this._buildRestorePreview(backupData),
      collections: this._buildRestoreList(backupData),
    };
  }

  async restoreBackup(backupData, options = {}, user, req) {
    try {
      logger.info(`[Restore] Started by ${user.name}`);
      const startTime = Date.now();

      const validation = await this.validateBackup(backupData);
      if (!validation.valid) {
        throwError("Invalid backup", 400);
      }

      const { collections = null, overwrite = false } = options;
      const results = {};

      for (const config of BACKUP_MODELS) {
        if (!config.includeInRestore) {
          results[config.name] = {
            skipped: true,
            reason: "Excluded from restore",
          };
          continue;
        }

        if (collections && !collections.includes(config.name)) {
          results[config.name] = { skipped: true, reason: "Not selected" };
          continue;
        }

        const docs = backupData.data[config.name] || [];
        if (docs.length === 0) {
          results[config.name] = {
            inserted: 0,
            skipped: 0,
            failed: 0,
            total: 0,
          };
          continue;
        }

        results[config.name] = await this._restoreCollection(
          config.model,
          config.name,
          docs,
          overwrite,
        );
      }

      results.schoolProfile = await this._restoreSchoolProfile(backupData.data.schoolProfile || []);

      const durationMs = Date.now() - startTime;
      const summary = this._buildRestoreSummary(results, durationMs);

      await createAuditLog({
        user,
        action: "RESTORE",
        module: "System",
        description: `Restored backup: ${summary.totalInserted} new, ${summary.totalSkipped} skipped, ${summary.totalFailed} failed`,
        resourceType: "Backup",
        before: { source: "backup_restore" },
        after: { results, durationMs },
        req,
      });

      logger.info(
        `[Restore] ✅ Complete — ${summary.totalInserted} new, ${summary.totalSkipped} skipped, in ${durationMs}ms`,
      );

      return summary;
    } catch (error) {
      logger.error(`[Restore] Failed: ${error.message}`);
      if (error.statusCode && error.statusCode < 500) throw error; // a bad file is the caller's mistake, not a server fault
      throwError(`Restore failed: ${error.message}`, 500);
    }
  }

  async _restoreCollection(Model, name, docs, overwrite = false) {
    let inserted = 0;
    let skipped = 0;
    let failed = 0;
    let replaced = 0;
    const failedIds = [];

    for (const doc of docs) {
      try {
        if (!doc._id) {
          failed++;
          continue;
        }

        const cleanDoc = this._cleanDocument(doc);
        const existing = await Model.findById(cleanDoc._id).lean();
        if (existing) {
          if (!overwrite) {
            skipped++;
            continue;
          }
          // "Repair" mode: put the backed-up version of this record back.
          await Model.replaceOne({ _id: cleanDoc._id }, cleanDoc);
          replaced++;
          continue;
        }

        await Model.create(cleanDoc);
        inserted++;
      } catch (err) {
        failed++;
        failedIds.push(doc._id);
        logger.warn(`[Restore] ${name} ${doc._id}: ${err.message}`);
      }
    }

    // Prove it: every record in the file must now exist in the database.
    let missing = 0;
    const ids = docs.map((d) => d._id).filter(Boolean).map((id) => this._cleanDocument({ _id: id })._id);
    for (let i = 0; i < ids.length; i += 1000) {
      const chunk = ids.slice(i, i + 1000);
      missing += chunk.length - (await Model.countDocuments({ _id: { $in: chunk } }));
    }

    return {
      inserted,
      replaced,
      skipped,
      failed,
      missing,
      total: docs.length,
      ...(failedIds.length > 0 && { failedIds: failedIds.slice(0, 5) }),
    };
  }

  /** Brings back the school's logo/signature/codes, but only into fields that are empty now. */
  async _restoreSchoolProfile(list) {
    const saved = list[0];
    if (!saved) return { inserted: 0, skipped: 0, failed: 0, total: 0 };
    try {
      const current = (await this._schoolProfile())[0];
      if (!current) return { inserted: 0, skipped: 1, failed: 0, total: 1 };
      const FIELDS = ["nameLines", "logo", "principalSignature", "address", "recognition", "udiseCode", "affiliationCode", "footer", "phone", "email"];
      const fill = {};
      for (const f of FIELDS) {
        const empty = current[f] == null || current[f] === "" || (Array.isArray(current[f]) && !current[f].length);
        const has = saved[f] != null && saved[f] !== "" && !(Array.isArray(saved[f]) && !saved[f].length);
        if (empty && has) fill[f] = saved[f];
      }
      if (!Object.keys(fill).length) return { inserted: 0, skipped: 1, failed: 0, total: 1 };
      await School.updateOne({ _id: current._id }, { $set: fill });
      return { inserted: 1, skipped: 0, failed: 0, total: 1 };
    } catch (err) {
      logger.warn(`[Restore] schoolProfile: ${err.message}`);
      return { inserted: 0, skipped: 0, failed: 1, total: 1 };
    }
  }

  _cleanDocument(doc) {
    const clean = { ...doc };
    delete clean.__v;
    if (clean._id && typeof clean._id === "string") {
      try {
        clean._id = new mongoose.Types.ObjectId(clean._id);
      } catch {
        // Keep as string if invalid
      }
    }
    return clean;
  }

  _buildRestorePreview(backupData) {
    const preview = {};
    for (const config of BACKUP_MODELS) {
      if (config.includeInRestore) {
        preview[config.name] = backupData.data[config.name]?.length || 0;
      }
    }
    return preview;
  }

  _buildRestoreList(backupData) {
    const rows = BACKUP_MODELS.filter((c) => c.includeInRestore).map((c) => ({
      key: c.name, label: c.label, group: c.group, count: backupData.data[c.name]?.length || 0,
    }));
    rows.push({ key: "schoolProfile", label: "School profile (logo, signature, codes)", group: "School", count: backupData.data.schoolProfile?.length || 0 });
    return rows;
  }

  _buildRestoreSummary(results, durationMs) {
    let totalInserted = 0;
    let totalSkipped = 0;
    let totalFailed = 0;
    let totalProcessed = 0;
    let totalReplaced = 0;
    let totalMissing = 0;

    Object.values(results).forEach((r) => {
      if (r.skipped === true) return;
      totalInserted += r.inserted || 0;
      totalSkipped += r.skipped || 0;
      totalFailed += r.failed || 0;
      totalProcessed += r.total || 0;
      totalReplaced += r.replaced || 0;
      totalMissing += r.missing || 0;
    });

    return {
      totalInserted,
      totalSkipped,
      totalFailed,
      totalProcessed,
      totalReplaced,
      totalMissing,
      durationMs,
      collections: results,
    };
  }

  async _getSchoolInfo() {
    try {
      const settings = await Settings.getSettings();
      return {
        name: settings?.schoolName || "Unknown",
        address: settings?.address || "",
        phone: settings?.phone || "",
        email: settings?.email || "",
      };
    } catch {
      return { name: "Unknown" };
    }
  }

  async _updateLastBackupTime() {
    try {
      await Settings.updateOne({}, { $set: { lastBackupAt: new Date() } });
    } catch (err) {
      logger.error(`[Backup] Failed to update lastBackupAt: ${err.message}`);
    }
  }
}

const backupService = new BackupService();
backupService.BACKUP_MODELS = BACKUP_MODELS; // exposed for tests
module.exports = backupService;
