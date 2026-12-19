"use strict";

const mongoose = require("mongoose");
const Exam = require("../../models/exam/Exam.model");
const ExamClassConfig = require("../../models/exam/ExamClassConfig.model");
const ExamTimetableEntry = require("../../models/exam/ExamTimetableEntry.model");
const examTimetable = require("./examTimetable.service");
const AcademicSession = require("../../models/AcademicSession.model");
const Class = require("../../models/Class.model");
const {
  EXAM_STATUS,
  EXAM_STATUS_LABELS,
  EXAM_TRANSITIONS,
  MANUAL_STATUSES_PHASE1,
  CONFIG_EDITABLE_STATUSES,
} = require("../../constants/examStatus");
const { logExamAudit } = require("./examAudit.service");
const ExamMarks = require("../../models/exam/ExamMarks.model");
const ExamMarksSubmission = require("../../models/exam/ExamMarksSubmission.model");
const ExamResult = require("../../models/exam/ExamResult.model");
const { findConfigConflicts } = require("./examConfigGuard");

const throwError = (message, statusCode = 400) => {
  throw Object.assign(new Error(message), { statusCode });
};

const assertId = (id, label = "ID") => {
  if (!mongoose.isValidObjectId(id)) throwError(`Invalid ${label}`, 400);
};

const label = (s) => EXAM_STATUS_LABELS[s] || s;

/**
 * Real, per-class progress of each exam (never a stored label): how many classes
 * have started, submitted, been locked and have a published / closed result.
 * One grouped query per collection, whatever the number of exams.
 */
const progressFor = async (examIds) => {
  const out = new Map(examIds.map((id) => [String(id), { classes: 0, started: 0, submitted: 0, locked: 0, published: 0, closed: 0 }]));
  if (!examIds.length) return out;
  const [cfg, subs, res] = await Promise.all([
    ExamClassConfig.aggregate([{ $match: { exam: { $in: examIds } } }, { $group: { _id: "$exam", n: { $sum: 1 } } }]),
    ExamMarksSubmission.aggregate([{ $match: { exam: { $in: examIds } } }, { $group: { _id: { exam: "$exam", status: "$status" }, n: { $sum: 1 } } }]),
    ExamResult.aggregate([{ $match: { exam: { $in: examIds } } }, { $group: { _id: { exam: "$exam", class: "$class" }, published: { $max: { $cond: [{ $eq: ["$status", "published"] }, 1, 0] } } } }]),
  ]);
  cfg.forEach((c) => (out.get(String(c._id)).classes = c.n));
  subs.forEach(({ _id, n }) => {
    const p = out.get(String(_id.exam));
    if (_id.status === "draft") p.started += n;
    if (_id.status === "submitted") { p.started += n; p.submitted += n; }
    if (_id.status === "locked") { p.started += n; p.submitted += n; p.locked += n; }
  });
  res.forEach(({ _id, published }) => {
    const p = out.get(String(_id.exam));
    if (published) p.published += 1;
    else p.closed += 1;
  });
  return out;
};

const { passingMarksFor } = require("./examMarksRules");
class ExamService {
  async _getExam(id) {
    assertId(id, "examination ID");
    const exam = await Exam.findById(id);
    if (!exam) throwError("Examination not found", 404);
    return exam;
  }

  async list(query) {
    const { page, limit, ...filter } = query;
    const q = {};
    if (filter.session) q.session = filter.session;
    if (filter.examType) q.examType = filter.examType;
    if (filter.status) q.status = filter.status;

    const [data, total] = await Promise.all([
      Exam.find(q)
        .populate("session", "name isActive")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Exam.countDocuments(q),
    ]);

    const progress = await progressFor(data.map((e) => e._id));
    data.forEach((e) => {
      e.progress = progress.get(String(e._id));
      e.configuredClasses = e.progress.classes;
    });

    return {
      data,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    };
  }

  async getById(id) {
    const exam = await this._getExam(id);
    await exam.populate("session", "name startDate endDate isActive");
    const configs = await ExamClassConfig.find({ exam: exam._id })
      .populate("class", "name section displayOrder isArchived")
      .lean();
    const progress = (await progressFor([exam._id])).get(String(exam._id));
    // Classes whose students were all shifted/archived are left out of the list
    // (their saved setup and marks stay in the database).
    const Student = require("../../models/Student.model");
    const sessionId = exam.session?._id || exam.session;
    const withStudents = new Set(
      (
        await Student.find({
          class: { $in: configs.filter((c) => c.class).map((c) => c.class._id) },
          session: sessionId,
          status: STUDENT_STATUS.ACTIVE,
        })
          .select("class")
          .lean()
      ).map((x) => String(x.class)),
    );
    const live = configs.filter((c) => c.class && withStudents.has(String(c.class._id)));
    return {
      ...exam.toObject(),
      classConfigs: live,
      emptyClassesHidden: configs.length - live.length,
      progress,
    };
  }

  async create(body, user, req) {
    const session = await AcademicSession.findById(body.session).lean();
    if (!session) throwError("Academic session not found", 404);

    const exam = new Exam({
      ...body,
      status: EXAM_STATUS.DRAFT,
      statusHistory: [
        {
          from: null,
          to: EXAM_STATUS.DRAFT,
          by: user._id,
          byName: user.name,
          reason: "Created",
        },
      ],
      createdBy: user._id,
      updatedBy: user._id,
    });
    try {
      await exam.save();
    } catch (err) {
      if (err.code === 11000) {
        throwError(
          "An examination with this name already exists in this session",
          409,
        );
      }
      throw err;
    }

    await logExamAudit({
      exam: exam._id,
      action: "EXAM_CREATED",
      user,
      req,
      after: exam.toObject(),
    });
    return exam;
  }

  async update(id, body, user, req) {
    const exam = await this._getExam(id);
    const fullyEditable = [
      EXAM_STATUS.DRAFT,
      EXAM_STATUS.CONFIGURATION_PENDING,
      EXAM_STATUS.SCHEDULED,
    ].includes(exam.status);
    if (!fullyEditable) {
      // Once started, only the start/end dates may change (not after results are published).
      if (exam.status === EXAM_STATUS.RESULTS_PUBLISHED) {
        throwError(
          `Examination dates cannot be changed once results are published`,
          409,
        );
      }
      const other = Object.keys(body).filter(
        (k) => !["startDate", "endDate", "passPercentage"].includes(k),
      );
      if (other.length > 0) {
        throwError(
          `Only the examination dates can be edited while status is ${label(exam.status)}`,
          409,
        );
      }
      const start = body.startDate !== undefined ? body.startDate : exam.startDate;
      const end = body.endDate !== undefined ? body.endDate : exam.endDate;
      if (!start || !end) {
        throwError("Start and end dates are required once an examination has started", 400);
      }
    }
    if (
      body.examType &&
      body.examType !== exam.examType &&
      exam.status === EXAM_STATUS.SCHEDULED
    ) {
      throwError(
        "Examination type cannot be changed once the exam is scheduled",
        409,
      );
    }

    const before = exam.toObject();
    Object.assign(exam, body, { updatedBy: user._id });
    try {
      await exam.save();
    } catch (err) {
      if (err.code === 11000) {
        throwError(
          "An examination with this name already exists in this session",
          409,
        );
      }
      throw err;
    }

    await logExamAudit({
      exam: exam._id,
      action: "EXAM_UPDATED",
      user,
      req,
      before,
      after: exam.toObject(),
    });
    return exam;
  }

  async changeStatus(id, { status: to, reason = "" }, user, req) {
    const exam = await this._getExam(id);
    const from = exam.status;

    if (!(EXAM_TRANSITIONS[from] || []).includes(to)) {
      throwError(
        `Invalid status change: ${label(from)} → ${label(to)}`,
        409,
      );
    }
    if (!MANUAL_STATUSES_PHASE1.includes(to)) {
      throwError(
        `${label(to)} is set automatically by the marks-entry and results workflow and cannot be set manually`,
        409,
      );
    }
    // Moving backwards needs an explanation for the audit trail.
    const isBackward =
      Object.keys(EXAM_TRANSITIONS).indexOf(to) <
      Object.keys(EXAM_TRANSITIONS).indexOf(from);
    if (isBackward && !reason.trim()) {
      throwError("A reason is required to move an examination back", 400);
    }

    if (to === EXAM_STATUS.SCHEDULED) {
      if (!exam.startDate || !exam.endDate) {
        throwError(
          "Set the examination start and end dates before scheduling",
          409,
        );
      }
      const configured = await ExamClassConfig.countDocuments({
        exam: exam._id,
      });
      if (configured === 0) {
        throwError(
          "Configure at least one class with subjects before scheduling",
          409,
        );
      }
      const incomplete = await examTimetable.incompleteClasses(exam._id);
      if (incomplete.length > 0) {
        throwError(
          `Complete the timetable before scheduling. Missing: ${incomplete
            .map((c) => `${c.label} (${c.have} of ${c.need} subjects)`)
            .join(", ")}`,
          409,
        );
      }
    }

    // Atomic compare-and-set: only applies if the status is still `from`.
    const updated = await Exam.findOneAndUpdate(
      { _id: exam._id, status: from },
      {
        $set: { status: to, updatedBy: user._id },
        $push: {
          statusHistory: {
            from,
            to,
            by: user._id,
            byName: user.name,
            reason,
            at: new Date(),
          },
        },
      },
      { new: true },
    );
    if (!updated) {
      throwError(
        "The examination status was changed by someone else. Refresh and try again.",
        409,
      );
    }

    await logExamAudit({
      exam: exam._id,
      action: "EXAM_STATUS_CHANGED",
      user,
      req,
      reason,
      before: { status: from },
      after: { status: to },
    });
    return updated;
  }

  async remove(id, user, req) {
    const exam = await this._getExam(id);
    if (exam.status !== EXAM_STATUS.DRAFT) {
      throwError("Only a Draft examination can be deleted", 409);
    }
    const snapshot = exam.toObject();
    const configs = await ExamClassConfig.find({ exam: exam._id }).lean();

    const res = await Exam.deleteOne({ _id: exam._id, status: EXAM_STATUS.DRAFT });
    if (res.deletedCount !== 1) {
      throwError("The examination changed state; deletion cancelled", 409);
    }
    await ExamClassConfig.deleteMany({ exam: exam._id });
    await ExamTimetableEntry.deleteMany({ exam: exam._id });

    await logExamAudit({
      exam: exam._id,
      action: "EXAM_DELETED",
      user,
      req,
      before: { exam: snapshot, classConfigs: configs },
    });
  }

  async listClassConfigs(id) {
    const exam = await this._getExam(id);
    return ExamClassConfig.find({ exam: exam._id })
      .populate("class", "name section displayOrder isArchived")
      .lean();
  }

  async upsertClassConfigs(id, { classIds, subjects }, user, req) {
    const exam = await this._getExam(id);
    if (!CONFIG_EDITABLE_STATUSES.includes(exam.status)) {
      throwError(
        `Class and subject configuration is locked while status is ${label(exam.status)}`,
        409,
      );
    }

    // Subject-level validation (clear messages before touching the database)
    const seen = new Set();
    const cleanSubjects = subjects.map((s, i) => {
      const nameKey = s.name.trim().toLowerCase();
      if (seen.has(nameKey)) {
        throwError(`Duplicate subject name: ${s.name.trim()}`, 400);
      }
      seen.add(nameKey);
      const internalMax = s.gradeOnly ? 0 : s.internalMax || 0;
      const oralMax = s.gradeOnly ? 0 : s.oralMax || 0;
      if (internalMax + oralMax >= s.maxMarks && !s.gradeOnly) {
        throwError(
          `Internal + Oral marks must be less than the maximum marks for ${s.name.trim()} (Written needs the rest)`,
          400,
        );
      }
      return {
        name: s.name.trim(),
        nameKey,
        maxMarks: s.gradeOnly ? 0 : s.maxMarks,
        passingMarks: s.gradeOnly ? 0 : passingMarksFor({ maxMarks: s.maxMarks, internalMax, oralMax }, exam.passPercentage),
        internalMax,
        oralMax,
        gradeOnly: !!s.gradeOnly,
        displayOrder: i,
      };
    });

    const classes = await Class.find({ _id: { $in: classIds } }).lean();
    if (classes.length !== classIds.length) {
      throwError("One or more classes were not found", 404);
    }
    for (const c of classes) {
      if (String(c.session) !== String(exam.session)) {
        throwError(
          `Class ${c.name} - ${c.section} does not belong to this examination's session`,
          400,
        );
      }
      if (c.isArchived) {
        throwError(`Class ${c.name} - ${c.section} is archived`, 400);
      }
    }

    // A subject that already has a timetable entry cannot be dropped or renamed
    // here; the admin must remove its timetable entry first.
    const keepKeys = cleanSubjects.map((x) => x.nameKey);
    const orphaned = await ExamTimetableEntry.find({
      exam: exam._id,
      class: { $in: classIds },
      subjectKey: { $nin: keepKeys },
    }).lean();
    if (orphaned.length > 0) {
      throwError(
        `Cannot remove or rename subjects that are already on the timetable: ${[
          ...new Set(orphaned.map((o) => o.subjectName)),
        ].join(", ")}. Remove them from the timetable first.`,
        409,
      );
    }

    // Marks may already be entered (exam ongoing / marks entry in progress).
    // Check every class first so nothing is half-saved, and refuse any change
    // that would lose or invalidate entered marks.
    for (const c of classes) {
      const current = await ExamClassConfig.findOne({ exam: exam._id, class: c._id }).lean();
      if (!current) continue;
      const rows = await ExamMarks.aggregate([
        { $match: { exam: exam._id, class: c._id } },
        {
          $match: {
            $or: [
              { marks: { $ne: null } },
              { internalMarks: { $ne: null } },
              { oralMarks: { $ne: null } },
              { grade: { $ne: null } },
            ],
          },
        },
        {
          $group: {
            _id: "$subjectKey",
            count: { $sum: 1 },
            maxMarks: { $max: "$marks" },
            maxInternal: { $max: "$internalMarks" },
            maxOral: { $max: "$oralMarks" },
          },
        },
      ]);
      const stats = new Map(rows.map((r) => [r._id, r]));
      const problems = findConfigConflicts({
        existingSubjects: current.subjects || [],
        newSubjects: cleanSubjects,
        stats,
      });
      if (problems.length) {
        throwError(`${c.name} - ${c.section}: ${problems.join(" ")}`, 409);
      }
    }

    const results = [];
    for (const c of classes) {
      const existing = await ExamClassConfig.findOne({
        exam: exam._id,
        class: c._id,
      }).lean();
      const doc = await ExamClassConfig.findOneAndUpdate(
        { exam: exam._id, class: c._id },
        {
          $set: {
            subjects: cleanSubjects,
            session: exam.session,
            updatedBy: user._id,
          },
        },
        { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
      );
      results.push(doc);
      await logExamAudit({
        exam: exam._id,
        classId: c._id,
        action: existing ? "EXAM_CLASS_CONFIG_UPDATED" : "EXAM_CLASS_CONFIG_CREATED",
        user,
        req,
        before: existing ? { subjects: existing.subjects } : null,
        after: { subjects: doc.subjects },
      });
    }
    return results;
  }

  async removeClassConfig(id, classId, user, req) {
    const exam = await this._getExam(id);
    assertId(classId, "class ID");
    if (!CONFIG_EDITABLE_STATUSES.includes(exam.status)) {
      throwError(
        `Class and subject configuration is locked while status is ${label(exam.status)}`,
        409,
      );
    }
    const hasTimetable = await ExamTimetableEntry.exists({
      exam: exam._id,
      class: classId,
    });
    if (hasTimetable) {
      throwError(
        "This class has timetable entries. Clear its timetable before removing it from the examination.",
        409,
      );
    }
    const hasMarks = await ExamMarks.exists({ exam: exam._id, class: classId });
    if (hasMarks) {
      throwError(
        "This class already has marks entered for this examination, so it cannot be removed from it.",
        409,
      );
    }
    const existing = await ExamClassConfig.findOneAndDelete({
      exam: exam._id,
      class: classId,
    }).lean();
    if (!existing) throwError("Class is not configured for this examination", 404);

    await logExamAudit({
      exam: exam._id,
      classId,
      action: "EXAM_CLASS_CONFIG_REMOVED",
      user,
      req,
      before: { subjects: existing.subjects },
    });
  }
}

module.exports = new ExamService();
