"use strict";

const mongoose = require("mongoose");
const Exam = require("../../models/exam/Exam.model");
const ExamClassConfig = require("../../models/exam/ExamClassConfig.model");
const ExamRollNumber = require("../../models/exam/ExamRollNumber.model");
const ExamMarks = require("../../models/exam/ExamMarks.model");
const ExamMarksSubmission = require("../../models/exam/ExamMarksSubmission.model");
const ExamResult = require("../../models/exam/ExamResult.model");
const ExamTimetableEntry = require("../../models/exam/ExamTimetableEntry.model");
const Attendance = require("../../models/Attendance.model");
const { ATTENDANCE_STATUS } = require("../../constants/attendanceStatus");
const Class = require("../../models/Class.model");
const examRollNumber = require("./examRollNumber.service");
const { rollCode } = require("../../utils/rollCode");
const Student = require("../../models/Student.model");
const { STUDENT_STATUS } = require("../../constants/studentStatus");
const { EXAM_STATUS, EXAM_STATUS_LABELS } = require("../../constants/examStatus");
const { logExamAudit } = require("./examAudit.service");
const examResult = require("./examResult.service");
const { componentMax, isEntered, normalizeEntry, snapshot, sameSnapshot, staleEntries } = require("./examMarksRules");
const {
  assertExamClassAccess,
  assertResultNotClosed,
  getTeacherClassId,
} = require("./examAccess.service");

const throwError = (message, statusCode = 400) => {
  throw Object.assign(new Error(message), { statusCode });
};

// Marks can be entered while the examination is ongoing or completed (papers
// finish at different times, so subject marks may be entered as soon as that
// paper is over).
const MARKS_ENTRY_STATUSES = Object.freeze([
  EXAM_STATUS.ONGOING,
  EXAM_STATUS.COMPLETED,
  EXAM_STATUS.MARKS_ENTRY_IN_PROGRESS,
]);

// Statuses in which the Admin may review, correct, lock or unlock marks.
const ADMIN_REVIEW_STATUSES = Object.freeze([
  EXAM_STATUS.MARKS_ENTRY_IN_PROGRESS,
  EXAM_STATUS.MARKS_SUBMITTED,
]);

// A class whose results are calculated or published cannot have its marks
// changed until those results are withdrawn (audited, reason required).
const assertNoLiveResults = async (exam, classId) => {
  const live = await ExamResult.exists({ exam: exam._id, class: classId, status: { $in: ["prepared", "published"] } });
  if (live) {
    throwError("Results for this class are calculated or published. Withdraw this class's results first.", 409);
  }
};

class ExamMarksService {
  // ── context & helpers ───────────────────────────────────────────────────
  // `classIdOverride` is set only by the admin entry routes; the class teacher
  // is always tied to their own linked class.
  async _context(user, examId, classIdOverride) {
    if (classIdOverride) {
      const { exam, config } = await this._adminContext(examId, classIdOverride);
      return { exam, config, classId: classIdOverride };
    }
    const classId = await getTeacherClassId(user);
    const { exam, config } = await assertExamClassAccess(user, examId, classId);
    await assertResultNotClosed(exam._id, classId);
    return { exam, config, classId };
  }

  _subject(config, rawKey) {
    let key = "";
    try {
      key = decodeURIComponent(String(rawKey || ""));
    } catch {
      throwError("Invalid subject", 400);
    }
    key = key.trim().toLowerCase();
    const subject = config.subjects.find((s) => s.nameKey === key);
    if (!subject) throwError("Subject is not configured for this class", 404);
    return subject;
  }

  /**
   * Students the teacher can enter marks for: active students of the class that
   * already have a roll number, in roll order. Active students without a roll
   * number are reported separately (they must be numbered by the Admin first).
   */
  async _roster(exam, classId) {
    await examRollNumber.ensureForClass(exam, classId);
    const [allRolls, allInClass] = await Promise.all([
      ExamRollNumber.find({ session: exam.session, class: classId })
        .sort({ rollNumber: 1 })
        .lean(),
      // Everyone who belongs to this class now (any status), so the lists never show
      // students who were shifted to another class.
      Student.find({ class: classId, session: exam.session })
        .select("name scholarNumber status")
        .lean(),
    ]);
    const inClass = new Set(allInClass.map((s) => String(s._id)));
    const activeStudents = allInClass.filter((s) => s.status === STUDENT_STATUS.ACTIVE);
    const activeIds = new Set(activeStudents.map((s) => String(s._id)));
    const rolls = allRolls.filter((r) => inClass.has(String(r.student)));
    const rolled = new Set(rolls.map((r) => String(r.student)));
    return {
      rolls, // every numbered student of this class (active or not)
      active: rolls.filter((r) => activeIds.has(String(r.student))),
      missingRoll: activeStudents
        .filter((s) => !rolled.has(String(s._id)))
        .map((s) => ({ _id: s._id, name: s.name, scholarNumber: s.scholarNumber })),
    };
  }

  async _submission(exam, classId) {
    return ExamMarksSubmission.findOne({ exam: exam._id, class: classId }).lean();
  }

  _canEdit(exam, submission) {
    return (
      MARKS_ENTRY_STATUSES.includes(exam.status) &&
      (submission?.status || "draft") === "draft"
    );
  }

  async _classInfo(classId) {
    const c = await Class.findById(classId).select("name section").lean();
    return { _id: classId, name: c?.name || "", section: c?.section || "" };
  }

  _examInfo(exam) {
    return {
      _id: exam._id,
      name: exam.name,
      examType: exam.examType,
      status: exam.status,
      session: exam.session,
    };
  }

  // ── dashboard / overview ────────────────────────────────────────────────
  async overview(user, examId) {
    const { exam, config, classId } = await this._context(user, examId);
    await exam.populate("session", "name");
    const roster = await this._roster(exam, classId);
    const submission = await this._submission(exam, classId);
    const marks = await ExamMarks.find({ exam: exam._id, class: classId })
      .select("subjectKey student attendance marks grade")
      .lean();
    const activeIds = new Set(roster.active.map((r) => String(r.student)));

    const subjects = config.subjects.map((s) => {
      const mine = marks.filter(
        (m) => m.subjectKey === s.nameKey && activeIds.has(String(m.student)),
      );
      const done = mine.filter(isEntered);
      return {
        key: s.nameKey,
        name: s.name,
        maxMarks: s.maxMarks,
        passingMarks: s.passingMarks,
        internalMax: s.internalMax || 0,
        oralMax: s.oralMax || 0,
        gradeOnly: !!s.gradeOnly,
        totalStudents: roster.active.length,
        entered: done.length,
        absent: mine.filter((m) => m.attendance === "absent").length,
        pending: roster.active.length - done.length,
      };
    });

    return {
      exam: this._examInfo(exam),
      class: await this._classInfo(classId),
      subjects,
      submission: {
        status: submission?.status || "draft",
        submittedAt: submission?.submittedAt || null,
        reopenCount: submission?.reopenCount || 0,
      },
      canEdit: this._canEdit(exam, submission),
      missingRoll: roster.missingRoll,
      entryOpen: MARKS_ENTRY_STATUSES.includes(exam.status),
    };
  }

  /**
   * Absence in marks entry comes from the system attendance of the subject's
   * exam date (never typed by hand).
   *  date    - the subject's timetable date ("YYYY-MM-DD") or null when not set
   *  marked  - true when attendance exists for the class on that date
   *  absent  - Set of student ids marked Absent that day
   */
  async _attendanceSync(exam, classId, subject) {
    const entry = await ExamTimetableEntry.findOne({
      exam: exam._id,
      class: classId,
      subjectKey: subject.nameKey,
    })
      .select("date")
      .lean();
    const date = entry?.date || null;
    if (!date) return { date: null, marked: false, absent: new Set() };
    const docs = await Attendance.find({
      class: classId,
      date: { $gte: new Date(`${date}T00:00:00.000Z`), $lte: new Date(`${date}T23:59:59.999Z`) },
    })
      .select("student status")
      .lean();
    return {
      date,
      marked: docs.length > 0,
      absent: new Set(docs.filter((d) => d.status === ATTENDANCE_STATUS.ABSENT).map((d) => String(d.student))),
    };
  }

  _attendanceMessage(sync, subject) {
    return sync.date
      ? `Attendance for ${sync.date} (${subject.name} exam date) has not been marked yet. Mark attendance for that date first, then enter marks.`
      : `The exam date of ${subject.name} is not set. Ask the Admin to set the timetable, then enter marks.`;
  }

  // ── marks sheet for one subject ─────────────────────────────────────────
  async sheet(user, examId, subjectKey) {
    const { exam, config, classId } = await this._context(user, examId);
    const subject = this._subject(config, subjectKey);
    return this._buildSheet(exam, classId, subject);
  }

  async _buildSheet(exam, classId, subject) {
    await exam.populate("session", "name");
    const [roster, submission, docs] = await Promise.all([
      this._roster(exam, classId),
      this._submission(exam, classId),
      ExamMarks.find({ exam: exam._id, class: classId, subjectKey: subject.nameKey }).lean(),
    ]);
    const byStudent = new Map(docs.map((d) => [String(d.student), d]));
    const studentInfo = await Student.find({
      _id: { $in: roster.rolls.map((r) => r.student) },
    })
      .select("status")
      .lean();
    const statusOf = new Map(studentInfo.map((s) => [String(s._id), s.status]));

    const cls = await Class.findById(classId).select("name section").lean();
    const sync = await this._attendanceSync(exam, classId, subject);
    const draft = !submission || submission.status === "draft";
    const rows = roster.rolls
      .filter((r) => statusOf.get(String(r.student)) === STUDENT_STATUS.ACTIVE || byStudent.has(String(r.student)))
      .map((r) => {
        const d = byStudent.get(String(r.student));
        return {
          studentId: r.student,
          rollNumber: r.rollNumber,
          rollCode: rollCode(cls, r.rollNumber),
          scholarNumber: r.scholarNumber,
          name: r.studentName,
          studentStatus: statusOf.get(String(r.student)) || "Unknown",
          // Draft rows follow the system attendance; submitted/locked rows keep what was saved.
          attendance: draft
            ? sync.absent.has(String(r.student)) ? "absent" : "present"
            : d?.attendance || "present",
          needsSave: draft && !!d && d.attendance !== (sync.absent.has(String(r.student)) ? "absent" : "present"),
          marks: d ? d.marks : null,
          writtenMarks: d ? d.writtenMarks ?? null : null,
          internalMarks: d ? d.internalMarks ?? null : null,
          oralMarks: d ? d.oralMarks ?? null : null,
          grade: d ? d.grade ?? null : null,
          remarks: d?.remarks || "",
          rowStatus: d?.status || "not_entered",
          updatedAt: d?.updatedAt || null,
          correctionCount: d?.correctionCount || 0,
          correctedAt: d?.correctedAt || null,
        };
      });

    return {
      exam: this._examInfo(exam),
      class: await this._classInfo(classId),
      subject: {
        key: subject.nameKey,
        name: subject.name,
        maxMarks: subject.maxMarks,
        passingMarks: subject.passingMarks,
        internalMax: subject.internalMax || 0,
        oralMax: subject.oralMax || 0,
        gradeOnly: !!subject.gradeOnly,
        writtenMax: componentMax(subject).written,
      },
      submission: {
        status: submission?.status || "draft",
        submittedAt: submission?.submittedAt || null,
        lockedAt: submission?.lockedAt || null,
        reopenCount: submission?.reopenCount || 0,
      },
      entryOpen: MARKS_ENTRY_STATUSES.includes(exam.status),
      examStatus: exam.status,
      attendance: {
        date: sync.date,
        marked: sync.marked,
        blocked: !sync.date || !sync.marked,
        message: !sync.date || !sync.marked ? this._attendanceMessage(sync, subject) : "",
      },
      canEdit: this._canEdit(exam, submission),
      canCorrect:
        submission?.status === "submitted" && ADMIN_REVIEW_STATUSES.includes(exam.status),
      rows,
      missingRoll: roster.missingRoll,
    };
  }

  // ── save draft ──────────────────────────────────────────────────────────
  async save(user, examId, subjectKey, entries, req, classIdOverride) {
    const { exam, config, classId } = await this._context(user, examId, classIdOverride);
    const subject = this._subject(config, subjectKey);

    if (!MARKS_ENTRY_STATUSES.includes(exam.status)) {
      throwError(
        `Marks entry is not open (examination status: ${EXAM_STATUS_LABELS[exam.status]})`,
        409,
      );
    }
    const submission = await this._submission(exam, classId);
    if (submission && submission.status !== "draft") {
      throwError(
        "Marks for this class are submitted and locked. Ask the Admin to reopen marks entry.",
        409,
      );
    }

    const sync = await this._attendanceSync(exam, classId, subject);
    if (!sync.date || !sync.marked) throwError(this._attendanceMessage(sync, subject), 409);
    // The client's present/absent is ignored: absence is the system attendance.
    entries = entries.map((e) =>
      sync.absent.has(String(e.studentId))
        ? { ...e, attendance: "absent", marks: null, internalMarks: null, oralMarks: null, grade: null }
        : { ...e, attendance: "present" },
    );

    const roster = await this._roster(exam, classId);
    const rollOf = new Map(roster.active.map((r) => [String(r.student), r]));

    // ── server-side validation (all problems reported together)
    const problems = [];
    const normalized = new Map();
    const seen = new Set();
    for (const e of entries) {
      const sid = String(e.studentId);
      const roll = rollOf.get(sid);
      if (seen.has(sid)) {
        problems.push(`Duplicate entry for student ${roll?.studentName || sid}`);
        continue;
      }
      seen.add(sid);
      if (!roll) {
        problems.push(`A student is not an active, numbered student of this class (${sid})`);
        continue;
      }
      const norm = normalizeEntry(subject, e, roll.studentName);
      problems.push(...norm.problems);
      normalized.set(sid, norm.value);
    }
    if (problems.length) {
      throwError(
        problems.slice(0, 5).join("; ") +
          (problems.length > 5 ? `; and ${problems.length - 5} more` : ""),
        400,
      );
    }

    const ids = entries.map((e) => e.studentId);
    const existing = await ExamMarks.find({
      exam: exam._id,
      class: classId,
      subjectKey: subject.nameKey,
      student: { $in: ids },
    }).lean();
    const before = new Map(existing.map((d) => [String(d.student), d]));

    // Never let an out-of-date page (a stale copy, another tab) overwrite newer marks.
    const stale = staleEntries(entries, before, normalized);
    if (stale.length) {
      const names = stale.slice(0, 3).map((e) => rollOf.get(String(e.studentId))?.studentName).filter(Boolean).join(", ");
      throwError(
        `Nothing was saved: the marks of ${stale.length} student(s) (${names}${stale.length > 3 ? ", ..." : ""}) were changed after you opened this page. Reload the page, check the marks and enter again.`,
        409,
      );
    }

    const ops = entries.map((e) => {
      const roll = rollOf.get(String(e.studentId));
      const v = normalized.get(String(e.studentId));
      return {
        updateOne: {
          // A submitted row does not match, so the upsert would try to insert a
          // duplicate and hit the unique index: a locked row can never be changed.
          filter: {
            exam: exam._id,
            class: classId,
            subjectKey: subject.nameKey,
            student: e.studentId,
            status: { $ne: "submitted" },
          },
          update: {
            $set: {
              session: exam.session,
              subjectName: subject.name,
              rollNumber: roll.rollNumber,
              scholarNumber: roll.scholarNumber,
              studentName: roll.studentName,
              maxMarks: subject.maxMarks,
              passingMarks: subject.passingMarks,
              internalMax: subject.internalMax || 0,
              oralMax: subject.oralMax || 0,
              gradeOnly: !!subject.gradeOnly,
              ...v,
              updatedBy: user._id,
            },
            $setOnInsert: { status: "draft", enteredBy: user._id },
          },
          upsert: true,
        },
      };
    });

    try {
      await ExamMarks.bulkWrite(ops, { ordered: false });
    } catch (err) {
      if (err.code === 11000 || err.writeErrors) {
        throwError(
          "Marks were submitted or changed while you were saving. Reload the page and review.",
          409,
        );
      }
      throw err;
    }

    await ExamMarksSubmission.updateOne(
      { exam: exam._id, class: classId },
      { $setOnInsert: { session: exam.session, status: "draft" } },
      { upsert: true },
    ).catch((err) => {
      if (err.code !== 11000) throw err; // concurrent first save: already created
    });

    // First saved marks move the examination to "Marks Entry In Progress".
    if ([EXAM_STATUS.ONGOING, EXAM_STATUS.COMPLETED].includes(exam.status)) {
      const from = exam.status;
      const moved = await Exam.findOneAndUpdate(
        { _id: exam._id, status: from },
        {
          $set: { status: EXAM_STATUS.MARKS_ENTRY_IN_PROGRESS },
          $push: {
            statusHistory: {
              from,
              to: EXAM_STATUS.MARKS_ENTRY_IN_PROGRESS,
              by: user._id,
              byName: user.name,
              reason: "First marks saved",
              at: new Date(),
            },
          },
        },
      );
      if (moved) {
        await logExamAudit({
          exam: exam._id,
          action: "EXAM_STATUS_CHANGED",
          user,
          req,
          reason: "First marks saved",
          before: { status: from },
          after: { status: EXAM_STATUS.MARKS_ENTRY_IN_PROGRESS },
        });
      }
    }

    const changes = [];
    for (const e of entries) {
      const roll = rollOf.get(String(e.studentId));
      const b = before.get(String(e.studentId));
      const after = normalized.get(String(e.studentId));
      const prev = b ? snapshot(b) : null;
      if (!prev || !sameSnapshot(prev, after)) {
        changes.push({
          student: roll.studentName,
          scholarNumber: roll.scholarNumber,
          rollNumber: roll.rollNumber,
          before: prev,
          after,
        });
      }
    }
    if (changes.length) {
      await logExamAudit({
        exam: exam._id,
        classId,
        action: "MARKS_SAVED",
        user,
        req,
        after: { subject: subject.name, changes },
      });
    }
    return { saved: entries.length, changed: changes.length };
  }

  // ── completeness (used before submission) ───────────────────────────────
  async _pending(exam, config, classId, roster) {
    const docs = await ExamMarks.find({ exam: exam._id, class: classId })
      .select("subjectKey student attendance marks grade")
      .lean();
    const done = new Set(
      docs
        .filter(isEntered)
        .map((d) => `${d.subjectKey}|${d.student}`),
    );
    const pending = [];
    for (const s of config.subjects) {
      const missing = roster.active.filter(
        (r) => !done.has(`${s.nameKey}|${r.student}`),
      ).length;
      if (missing > 0) pending.push({ subject: s.name, missing });
    }
    return pending;
  }

  // ── submit to admin ─────────────────────────────────────────────────────
  async submit(user, examId, req, classIdOverride) {
    const { exam, config, classId } = await this._context(user, examId, classIdOverride);
    if (!MARKS_ENTRY_STATUSES.includes(exam.status)) {
      throwError(
        `Marks entry is not open (examination status: ${EXAM_STATUS_LABELS[exam.status]})`,
        409,
      );
    }
    const submission = await this._submission(exam, classId);
    if (submission && submission.status !== "draft") {
      throwError("Marks for this class are already submitted", 409);
    }

    const roster = await this._roster(exam, classId);
    if (roster.active.length === 0) {
      throwError("There are no numbered students in this class", 409);
    }
    if (roster.missingRoll.length > 0) {
      throwError(
        `These students have no roll number yet: ${roster.missingRoll
          .map((s) => s.name)
          .join(", ")}. Ask the Admin to assign roll numbers.`,
        409,
      );
    }
    // Attendance must be marked, and saved marks must match it (it may have changed since saving).
    for (const subj of config.subjects) {
      const sync = await this._attendanceSync(exam, classId, subj);
      if (!sync.date || !sync.marked) throwError(this._attendanceMessage(sync, subj), 409);
      const saved = await ExamMarks.find({ exam: exam._id, class: classId, subjectKey: subj.nameKey })
        .select("student attendance")
        .lean();
      const stale = saved.filter(
        (d) => d.attendance !== (sync.absent.has(String(d.student)) ? "absent" : "present"),
      );
      if (stale.length) {
        throwError(
          `Attendance changed for ${subj.name} after marks were saved. Open ${subj.name}, review and save again.`,
          409,
        );
      }
    }
    const pending = await this._pending(exam, config, classId, roster);
    if (pending.length > 0) {
      throwError(
        `Marks are incomplete: ${pending
          .map((p) => `${p.subject} (${p.missing} pending)`)
          .join(", ")}`,
        409,
      );
    }

    // Lock the rows first, then re-verify; revert if a concurrent edit slipped in.
    await ExamMarks.updateMany(
      { exam: exam._id, class: classId, status: "draft" },
      { $set: { status: "submitted" } },
    );
    const stillPending = await this._pending(exam, config, classId, roster);
    if (stillPending.length > 0) {
      await ExamMarks.updateMany(
        { exam: exam._id, class: classId, status: "submitted" },
        { $set: { status: "draft" } },
      );
      throwError("Marks changed while submitting. Review them and submit again.", 409);
    }

    const locked = await ExamMarksSubmission.findOneAndUpdate(
      { exam: exam._id, class: classId, status: { $ne: "submitted" } },
      {
        $set: {
          session: exam.session,
          status: "submitted",
          submittedAt: new Date(),
          submittedBy: user._id,
        },
        $push: {
          history: { action: "submitted", at: new Date(), by: user._id, byName: user.name },
        },
      },
      { new: true, upsert: true },
    ).catch((err) => {
      if (err.code === 11000) return null;
      throw err;
    });
    if (!locked) {
      throwError("Marks for this class were already submitted", 409);
    }

    // Every configured class submitted → Marks Submitted.
    const [total, submitted] = await Promise.all([
      ExamClassConfig.countDocuments({ exam: exam._id }),
      ExamMarksSubmission.countDocuments({
        exam: exam._id,
        status: { $in: ["submitted", "locked"] },
      }),
    ]);
    let examStatus = exam.status;
    if (submitted >= total && exam.status === EXAM_STATUS.MARKS_ENTRY_IN_PROGRESS) {
      const moved = await Exam.findOneAndUpdate(
        { _id: exam._id, status: EXAM_STATUS.MARKS_ENTRY_IN_PROGRESS },
        {
          $set: { status: EXAM_STATUS.MARKS_SUBMITTED },
          $push: {
            statusHistory: {
              from: EXAM_STATUS.MARKS_ENTRY_IN_PROGRESS,
              to: EXAM_STATUS.MARKS_SUBMITTED,
              by: user._id,
              byName: user.name,
              reason: "All classes submitted",
              at: new Date(),
            },
          },
        },
      );
      if (moved) {
        examStatus = EXAM_STATUS.MARKS_SUBMITTED;
        await logExamAudit({
          exam: exam._id,
          action: "EXAM_STATUS_CHANGED",
          user,
          req,
          reason: "All classes submitted",
          before: { status: EXAM_STATUS.MARKS_ENTRY_IN_PROGRESS },
          after: { status: EXAM_STATUS.MARKS_SUBMITTED },
        });
      }
    }

    await logExamAudit({
      exam: exam._id,
      classId,
      action: "MARKS_SUBMITTED",
      user,
      req,
      after: {
        students: roster.active.length,
        subjects: config.subjects.map((s) => s.name),
      },
    });
    return { status: "submitted", examStatus };
  }

  // ── admin: reopen a submitted class ─────────────────────────────────────
  async reopen(examId, classId, { reason }, user, req) {
    if (!mongoose.isValidObjectId(examId)) throwError("Invalid examination ID", 400);
    if (!mongoose.isValidObjectId(classId)) throwError("Invalid class ID", 400);
    const exam = await Exam.findById(examId);
    if (!exam) throwError("Examination not found", 404);

    if (
      ![EXAM_STATUS.MARKS_ENTRY_IN_PROGRESS, EXAM_STATUS.MARKS_SUBMITTED].includes(exam.status)
    ) {
      throwError(
        `Marks entry cannot be reopened while status is ${EXAM_STATUS_LABELS[exam.status]}`,
        409,
      );
    }
    await assertNoLiveResults(exam, classId);
    const submission = await ExamMarksSubmission.findOne({ exam: exam._id, class: classId });
    if (submission && submission.status === "locked") {
      throwError("These marks are locked. Unlock them first, with a reason.", 409);
    }
    if (!submission || submission.status !== "submitted") {
      throwError("This class has no submitted marks to reopen", 409);
    }

    // Keep the submitted values in the audit trail before anything changes.
    const submittedRows = await ExamMarks.find({ exam: exam._id, class: classId })
      .select("subjectName rollNumber scholarNumber studentName attendance marks writtenMarks internalMarks oralMarks grade remarks")
      .lean();

    const reopened = await ExamMarksSubmission.findOneAndUpdate(
      { _id: submission._id, status: "submitted" },
      {
        $set: { status: "draft" },
        $inc: { reopenCount: 1 },
        $push: {
          history: {
            action: "reopened",
            at: new Date(),
            by: user._id,
            byName: user.name,
            reason: reason.trim(),
          },
        },
      },
      { new: true },
    );
    if (!reopened) throwError("Marks were reopened by someone else. Refresh.", 409);
    await ExamMarks.updateMany(
      { exam: exam._id, class: classId, status: "submitted" },
      { $set: { status: "draft" } },
    );

    if (exam.status === EXAM_STATUS.MARKS_SUBMITTED) {
      await Exam.findOneAndUpdate(
        { _id: exam._id, status: EXAM_STATUS.MARKS_SUBMITTED },
        {
          $set: { status: EXAM_STATUS.MARKS_ENTRY_IN_PROGRESS },
          $push: {
            statusHistory: {
              from: EXAM_STATUS.MARKS_SUBMITTED,
              to: EXAM_STATUS.MARKS_ENTRY_IN_PROGRESS,
              by: user._id,
              byName: user.name,
              reason: `Marks entry reopened: ${reason.trim()}`,
              at: new Date(),
            },
          },
        },
      );
    }

    await logExamAudit({
      exam: exam._id,
      classId,
      action: "MARKS_REOPENED",
      user,
      req,
      reason: reason.trim(),
      before: {
        submissionStatus: "submitted",
        examStatus: exam.status,
        submittedMarks: submittedRows,
      },
      after: {
        submissionStatus: "draft",
        examStatus:
          exam.status === EXAM_STATUS.MARKS_SUBMITTED
            ? EXAM_STATUS.MARKS_ENTRY_IN_PROGRESS
            : exam.status,
      },
    });
    return { status: "draft" };
  }

  // ════════════════════════ ADMIN: monitoring, review, correction, lock ═════
  async _adminContext(examId, classId) {
    if (!mongoose.isValidObjectId(examId)) throwError("Invalid examination ID", 400);
    if (!mongoose.isValidObjectId(classId)) throwError("Invalid class ID", 400);
    const exam = await Exam.findById(examId);
    if (!exam) throwError("Examination not found", 404);
    const config = await ExamClassConfig.findOne({ exam: exam._id, class: classId }).lean();
    if (!config) throwError("Class is not configured for this examination", 404);
    return { exam, config };
  }

  async monitor(examId) {
    if (!mongoose.isValidObjectId(examId)) throwError("Invalid examination ID", 400);
    const exam = await Exam.findById(examId).populate("session", "name");
    if (!exam) throwError("Examination not found", 404);

    const configs = (
      await ExamClassConfig.find({ exam: exam._id })
        .populate("class", "name section displayOrder")
        .lean()
    ).filter((c) => c.class);
    const classIds = configs.map((c) => c.class._id);

    const [rolls, activeStudents, subs, marks] = await Promise.all([
      ExamRollNumber.find({ session: exam.session._id, class: { $in: classIds } })
        .select("class student")
        .lean(),
      Student.find({
        class: { $in: classIds },
        session: exam.session._id,
        status: STUDENT_STATUS.ACTIVE,
      })
        .select("class")
        .lean(),
      ExamMarksSubmission.find({ exam: exam._id }).lean(),
      ExamMarks.find({ exam: exam._id })
        .select("class subjectKey student attendance marks grade status")
        .lean(),
    ]);
    // none | closed (calculated, hidden) | open (published) per class
    const resultRows = await ExamResult.aggregate([
      { $match: { exam: exam._id, status: { $in: ["prepared", "published"] } } },
      { $group: { _id: "$class", students: { $sum: 1 }, published: { $sum: { $cond: [{ $eq: ["$status", "published"] }, 1, 0] } } } },
    ]);
    const resultByClass = new Map(resultRows.map((r) => [String(r._id), r.published >= r.students ? "open" : "closed"]));

    const subByClass = new Map(subs.map((x) => [String(x.class), x]));
    // Group once by class; filtering the full lists for every class made this
    // endpoint slower the more classes and marks an examination had.
    const groupBy = (list, keyOf) => {
      const m = new Map();
      for (const item of list) {
        const k = keyOf(item);
        if (!m.has(k)) m.set(k, []);
        m.get(k).push(item);
      }
      return m;
    };
    const activeByClass = groupBy(activeStudents, (x) => String(x.class));
    const rollsByClass = groupBy(rolls, (x) => String(x.class));
    const marksByClass = groupBy(marks, (x) => String(x.class));
    // A class whose students were all shifted or archived has nothing left to
    // mark, so it is not listed (its saved marks stay safe in the database).
    const classes = configs
      .filter((c) => (activeByClass.get(String(c.class._id)) || []).length > 0)
      .sort(
        (a, b) =>
          (a.class.displayOrder ?? 0) - (b.class.displayOrder ?? 0) ||
          `${a.class.name}${a.class.section}`.localeCompare(`${b.class.name}${b.class.section}`),
      )
      .map((c) => {
        const cid = String(c.class._id);
        const active = new Set((activeByClass.get(cid) || []).map((s) => String(s._id)));
        const numbered = new Set(
          (rollsByClass.get(cid) || []).filter((r) => active.has(String(r.student))).map((r) => String(r.student)),
        );
        const total = numbered.size;
        const classMarks = (marksByClass.get(cid) || []).filter((m) => numbered.has(String(m.student)));
        const marksBySubject = groupBy(classMarks, (m) => m.subjectKey);

        const subjects = c.subjects.map((s) => {
          const mine = marksBySubject.get(s.nameKey) || [];
          const entered = mine.filter(isEntered);
          return {
            key: s.nameKey,
            name: s.name,
            maxMarks: s.maxMarks,
            passingMarks: s.passingMarks,
            internalMax: s.internalMax || 0,
        oralMax: s.oralMax || 0,
            gradeOnly: !!s.gradeOnly,
            totalStudents: total,
            entered: entered.length,
            pending: total - entered.length,
            absent: mine.filter((m) => m.attendance === "absent").length,
            draft: entered.filter((m) => m.status === "draft").length,
            submitted: entered.filter((m) => m.status === "submitted").length,
            completion: total ? Math.round((entered.length / total) * 100) : 0,
          };
        });
        const need = total * subjects.length;
        const have = subjects.reduce((a, s) => a + s.entered, 0);
        const sub = subByClass.get(cid);
        return {
          class: { _id: c.class._id, name: c.class.name, section: c.class.section },
          submission: {
            status: sub?.status || "not_started",
            submittedAt: sub?.submittedAt || null,
            lockedAt: sub?.lockedAt || null,
            reopenCount: sub?.reopenCount || 0,
          },
          result: resultByClass.get(cid) || "none",
          totalStudents: total,
          missingRoll: active.size - total,
          subjects,
          completion: need ? Math.round((have / need) * 100) : 0,
        };
      });

    return {
      exam: {
        _id: exam._id,
        name: exam.name,
        examType: exam.examType,
        status: exam.status,
        session: exam.session,
      },
      classes,
      summary: {
        classes: classes.length,
        submitted: classes.filter((c) => c.submission.status === "submitted").length,
        locked: classes.filter((c) => c.submission.status === "locked").length,
        inProgress: classes.filter((c) => c.submission.status === "draft").length,
        notStarted: classes.filter((c) => c.submission.status === "not_started").length,
      },
    };
  }

  // Admin entering marks on behalf of a class (draft marks only). Same rules and
  // audit trail as the class teacher; the audit actor is the Admin.
  adminSave(user, examId, classId, subjectKey, entries, req) {
    return this.save(user, examId, subjectKey, entries, req, classId);
  }

  adminSubmit(user, examId, classId, req) {
    return this.submit(user, examId, req, classId);
  }

  async adminSheet(examId, classId, subjectKey) {
    const { exam, config } = await this._adminContext(examId, classId);
    const subject = this._subject(config, subjectKey);
    return this._buildSheet(exam, classId, subject);
  }

  // Admin correction of SUBMITTED (not locked) marks. Reason mandatory; every
  // change is audited with before/after values.
  async correct(examId, classId, subjectKey, { entries, reason }, user, req) {
    const { exam, config } = await this._adminContext(examId, classId);
    const subject = this._subject(config, subjectKey);
    if (!ADMIN_REVIEW_STATUSES.includes(exam.status)) {
      throwError(
        `Marks cannot be corrected while the examination is ${EXAM_STATUS_LABELS[exam.status]}`,
        409,
      );
    }
    const submission = await this._submission(exam, classId);
    if (!submission || submission.status === "draft") {
      throwError("These marks are not submitted yet. The class teacher is still entering them.", 409);
    }
    if (submission.status === "locked") {
      throwError("These marks are locked. Unlock them first, with a reason.", 409);
    }

    const existing = await ExamMarks.find({
      exam: exam._id,
      class: classId,
      subjectKey: subject.nameKey,
    }).lean();
    const byStudent = new Map(existing.map((d) => [String(d.student), d]));

    const problems = [];
    const normalized = new Map();
    const seen = new Set();
    for (const e of entries) {
      const sid = String(e.studentId);
      const row = byStudent.get(sid);
      if (seen.has(sid)) {
        problems.push(`Duplicate entry for student ${row?.studentName || sid}`);
        continue;
      }
      seen.add(sid);
      if (!row) {
        problems.push(`No submitted marks exist for student ${sid}`);
        continue;
      }
      const norm = normalizeEntry(subject, e, row.studentName);
      problems.push(...norm.problems);
      if (e.attendance === "present" && norm.value.marks === null && norm.value.grade === null) {
        problems.push(
          `${row.studentName}: ${subject.gradeOnly ? "a grade" : "complete marks"} required for a present student`,
        );
      }
      normalized.set(sid, norm.value);
    }
    if (problems.length) {
      throwError(
        problems.slice(0, 5).join("; ") +
          (problems.length > 5 ? `; and ${problems.length - 5} more` : ""),
        400,
      );
    }

    const changes = [];
    const ops = [];
    for (const e of entries) {
      const row = byStudent.get(String(e.studentId));
      const after = normalized.get(String(e.studentId));
      const prev = snapshot(row);
      if (sameSnapshot(prev, after)) continue;
      changes.push({
        student: row.studentName,
        scholarNumber: row.scholarNumber,
        rollNumber: row.rollNumber,
        before: prev,
        after,
      });
      ops.push({
        updateOne: {
          filter: {
            _id: row._id,
            status: "submitted",
            attendance: row.attendance,
            marks: row.marks ?? null,
            writtenMarks: row.writtenMarks ?? null,
            internalMarks: row.internalMarks ?? null,
            oralMarks: row.oralMarks ?? null,
            grade: row.grade ?? null,
          },
          update: {
            $set: { ...after, updatedBy: user._id, correctedBy: user._id, correctedAt: new Date() },
            $inc: { correctionCount: 1 },
          },
        },
      });
    }
    if (ops.length === 0) throwError("No changes to save", 400);

    const res = await ExamMarks.bulkWrite(ops, { ordered: true });
    if ((res.modifiedCount ?? res.nModified ?? ops.length) !== ops.length) {
      throwError("Some marks changed while you were correcting them. Reload and try again.", 409);
    }

    await logExamAudit({
      exam: exam._id,
      classId,
      action: "MARKS_CORRECTED_BY_ADMIN",
      user,
      req,
      reason: reason.trim(),
      after: { subject: subject.name, changes },
    });
    return { corrected: changes.length };
  }

  // Approve and lock a submitted class. Locked marks cannot be corrected or
  // reopened until the Admin unlocks them with a reason.
  async lock(examId, classId, user, req) {
    const { exam } = await this._adminContext(examId, classId);
    if (!ADMIN_REVIEW_STATUSES.includes(exam.status)) {
      throwError(
        `Marks cannot be locked while the examination is ${EXAM_STATUS_LABELS[exam.status]}`,
        409,
      );
    }
    const locked = await ExamMarksSubmission.findOneAndUpdate(
      { exam: exam._id, class: classId, status: "submitted" },
      {
        $set: { status: "locked", lockedAt: new Date(), lockedBy: user._id },
        $push: { history: { action: "locked", at: new Date(), by: user._id, byName: user.name } },
      },
      { new: true },
    );
    if (!locked) throwError("Only submitted marks can be locked", 409);

    // Approving a class calculates and publishes its result straight away. If the
    // marks are not complete enough to calculate, the lock is undone so nothing is
    // left half done, and the Admin is told what to fix.
    let resultInfo;
    try {
      await examResult.calculateClass(exam._id, classId, user, req);
      resultInfo = await examResult.publishClass(exam._id, classId, user, req);
    } catch (err) {
      await ExamResult.deleteMany({ exam: exam._id, class: classId, status: "prepared" });
      await ExamMarksSubmission.updateOne(
        { exam: exam._id, class: classId, status: "locked" },
        {
          $set: { status: "submitted", lockedAt: null, lockedBy: null },
          $push: { history: { action: "unlocked", at: new Date(), by: user._id, byName: user.name, reason: "Automatic: result could not be calculated" } },
        },
      );
      await examResult._syncExam(exam._id, user, "Lock undone: result could not be calculated");
      const detail = await examResult.validate(exam._id).then((v) => v.classes.find((c) => String(c.class._id) === String(classId))?.issues || []).catch(() => []);
      throw Object.assign(
        new Error(`Marks were not locked because the result could not be calculated. ${detail.slice(0, 5).join("; ") || err.message}`),
        { statusCode: err.statusCode || 409 },
      );
    }

    await logExamAudit({
      exam: exam._id,
      classId,
      action: "MARKS_LOCKED",
      user,
      req,
      before: { submissionStatus: "submitted" },
      after: { submissionStatus: "locked", resultsPublished: resultInfo.students },
    });
    return { status: "locked", resultsPublished: resultInfo.students };
  }

  async unlock(examId, classId, { reason }, user, req) {
    let { exam } = await this._adminContext(examId, classId);
    // Unlocking withdraws this class's result first; it is recalculated and
    // published again when the corrected marks are approved and locked.
    const live = await ExamResult.exists({ exam: exam._id, class: classId, status: { $in: ["prepared", "published"] } });
    if (live) {
      await examResult.withdrawClass(exam._id, classId, { reason: `Marks unlocked: ${reason.trim()}` }, user, req);
      exam = (await this._adminContext(examId, classId)).exam;
    }
    if (!ADMIN_REVIEW_STATUSES.includes(exam.status)) {
      throwError(
        `Marks cannot be unlocked while the examination is ${EXAM_STATUS_LABELS[exam.status]}`,
        409,
      );
    }
    const current = await ExamMarksSubmission.findOne({ exam: exam._id, class: classId }).select("status").lean();
    if (!current || !["locked", "submitted"].includes(current.status)) {
      throwError("There are no submitted or locked marks to unlock", 409);
    }
    if (current.status === "locked") {
      const unlocked = await ExamMarksSubmission.findOneAndUpdate(
        { exam: exam._id, class: classId, status: "locked" },
        {
          $set: { status: "submitted", lockedAt: null },
          $push: {
            history: { action: "unlocked", at: new Date(), by: user._id, byName: user.name, reason: reason.trim() },
          },
        },
        { new: true },
      );
      if (!unlocked) throwError("These marks were unlocked by someone else. Refresh.", 409);
      await logExamAudit({
        exam: exam._id,
        classId,
        action: "MARKS_UNLOCKED",
        user,
        req,
        reason: reason.trim(),
        before: { submissionStatus: "locked" },
        after: { submissionStatus: "submitted" },
      });
    }
    // Unlock always reopens marks entry, so the class teacher (or Admin) can edit again.
    await this.reopen(examId, classId, { reason }, user, req);
    return { status: "draft" };
  }
}

module.exports = new ExamMarksService();
module.exports.MARKS_ENTRY_STATUSES = MARKS_ENTRY_STATUSES;
