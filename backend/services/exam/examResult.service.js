"use strict";

const mongoose = require("mongoose");
const { healClassExamData } = require("./examShift.service");
const Exam = require("../../models/exam/Exam.model");
const ExamClassConfig = require("../../models/exam/ExamClassConfig.model");
const ExamRollNumber = require("../../models/exam/ExamRollNumber.model");
const ExamMarks = require("../../models/exam/ExamMarks.model");
const ExamMarksSubmission = require("../../models/exam/ExamMarksSubmission.model");
const ExamResult = require("../../models/exam/ExamResult.model");
const Student = require("../../models/Student.model");
const { STUDENT_STATUS } = require("../../constants/studentStatus");
const { EXAM_STATUS, EXAM_STATUS_LABELS } = require("../../constants/examStatus");
const { logExamAudit } = require("./examAudit.service");
const { getTeacherClassId, assertResultNotClosed } = require("./examAccess.service");
const { GRADES, componentMax, subjectResult , passingMarksFor } = require("./examMarksRules");

const throwError = (message, statusCode = 400) => {
  throw Object.assign(new Error(message), { statusCode });
};

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const isNum = (v) => typeof v === "number" && Number.isFinite(v);

/**
 * Results.
 *  - Subject-wise Pass/Fail: the WRITTEN marks against the subject's passing marks
 *    (internal/oral marks do not count towards passing).
 *  - Absent is shown as Absent (never zero, never Fail).
 *  - Percentage = obtained / maximum * 100.
 *  - Overall total/percentage exist only when the student is present in every
 *    subject; otherwise the overall figure is "Incomplete" (approved rule).
 *  - Overall PASS/FAIL (where shown) = overall percentage >= 33% in every class; no grades, no ranks here.
 *  - Calculation requires every class's marks to be approved (locked).
 */
class ExamResultService {
  async _exam(examId) {
    if (!mongoose.isValidObjectId(examId)) throwError("Invalid examination ID", 400);
    const exam = await Exam.findById(examId);
    if (!exam) throwError("Examination not found", 404);
    return exam;
  }

  // Reads everything needed to check and calculate, class by class.
  async _gather(exam, onlyClassId) {
    const configs = (
      await ExamClassConfig.find({ exam: exam._id })
        .populate("class", "name section displayOrder")
        .lean()
    )
      .filter((c) => c.class && (!onlyClassId || String(c.class._id) === String(onlyClassId)))
      .sort(
        (a, b) =>
          (a.class.displayOrder ?? 0) - (b.class.displayOrder ?? 0) ||
          `${a.class.name}${a.class.section}`.localeCompare(`${b.class.name}${b.class.section}`),
      );
    const classIds = configs.map((c) => c.class._id);
    const sessionId = exam.session?._id || exam.session;
    // Students shifted between sections bring their records along before we read them.
    for (const id of classIds) await healClassExamData(id, sessionId);
    const [rolls, active, subs, marks] = await Promise.all([
      ExamRollNumber.find({ session: sessionId, class: { $in: classIds } })
        .select("class student rollNumber scholarNumber studentName")
        .lean(),
      Student.find({ class: { $in: classIds }, session: sessionId, status: STUDENT_STATUS.ACTIVE })
        .select("class")
        .lean(),
      ExamMarksSubmission.find({ exam: exam._id, class: { $in: classIds } }).lean(),
      ExamMarks.find({ exam: exam._id, class: { $in: classIds } }).lean(),
    ]);
    // Classes left with no active students (all shifted/archived) are skipped.
    const withStudents = new Set(active.map((s) => String(s.class)));
    const live = configs.filter((c) => withStudents.has(String(c.class._id)));
    return { configs: live, rolls, active, subs, marks };
  }

  // Per-class checks. `issues` block calculation; `notes` are informational.
  _check(g) {
    const classes = g.configs.map((c) => {
      const cid = String(c.class._id);
      const activeIds = new Set(g.active.filter((s) => String(s.class) === cid).map((s) => String(s._id)));
      const roster = g.rolls
        .filter((r) => String(r.class) === cid && activeIds.has(String(r.student)))
        .sort((a, b) => a.rollNumber - b.rollNumber);
      const rosterIds = new Set(roster.map((r) => String(r.student)));
      const sub = g.subs.find((x) => String(x.class) === cid);
      const classMarks = g.marks.filter((m) => String(m.class) === cid);
      const issues = [];
      const notes = [];

      if (!sub) issues.push("Marks entry has not started");
      else if (sub.status === "draft") issues.push("Class teacher has not submitted the marks");
      else if (sub.status === "submitted") issues.push("Marks are submitted but not yet approved and locked by the Admin");
      if (roster.length === 0) issues.push("No numbered active students");
      const unnumbered = activeIds.size - roster.length;
      if (unnumbered > 0) issues.push(`${unnumbered} active student(s) have no roll number`);

      let absent = 0;
      for (const s of c.subjects) {
        const rows = classMarks.filter((m) => m.subjectKey === s.nameKey && rosterIds.has(String(m.student)));
        const seen = new Set();
        let missing = roster.length;
        let invalid = 0;
        let dup = 0;
        let abs = 0;
        for (const m of rows) {
          const sid = String(m.student);
          if (seen.has(sid)) {
            dup++;
            continue;
          }
          seen.add(sid);
          if (m.attendance === "absent") {
            abs++;
            missing--;
            if (isNum(m.marks) || (m.grade ?? null) !== null) invalid++;
          } else if (s.gradeOnly) {
            if ((m.grade ?? null) !== null) {
              missing--;
              if (!GRADES.includes(m.grade) || isNum(m.marks)) invalid++;
            }
          } else if (isNum(m.marks)) {
            missing--;
            const { written, internal, oral } = componentMax(s);
            const parts = internal > 0 || oral > 0;
            if (
              m.marks < 0 ||
              m.marks > s.maxMarks ||
              (parts &&
                (!isNum(m.writtenMarks) ||
                  (internal > 0 && (!isNum(m.internalMarks) || m.internalMarks > internal)) ||
                  (oral > 0 && (!isNum(m.oralMarks) || m.oralMarks > oral)) ||
                  m.writtenMarks > written))
            ) {
              invalid++;
            }
          }
          // present + no marks stays counted as missing
        }
        if (missing > 0) issues.push(`${s.name}: ${missing} student(s) have no marks`);
        if (invalid > 0) issues.push(`${s.name}: ${invalid} record(s) have invalid marks`);
        if (dup > 0) issues.push(`${s.name}: ${dup} duplicate record(s)`);
        if (abs > 0) notes.push(`${s.name}: ${abs} absent`);
        absent += abs;
      }
      return {
        class: { _id: c.class._id, name: c.class.name, section: c.class.section },
        submissionStatus: sub?.status || "not_started",
        students: roster.length,
        subjects: c.subjects.length,
        absentRecords: absent,
        issues,
        notes,
        ready: issues.length === 0,
      };
    });
    return {
      classes,
      ready: classes.length > 0 && classes.every((c) => c.ready),
      noClasses: classes.length === 0,
    };
  }

  _build(g, check, exam, user, versionOf) {
    const docs = [];
    for (const c of g.configs) {
      const cid = String(c.class._id);
      const version = versionOf(cid);
      const ok = check.classes.find((x) => String(x.class._id) === cid);
      if (!ok?.ready) continue;
      const activeIds = new Set(g.active.filter((s) => String(s.class) === cid).map((s) => String(s._id)));
      const roster = g.rolls.filter((r) => String(r.class) === cid && activeIds.has(String(r.student)));
      const passPct = exam.passPercentage || 33;
      for (const r of roster) {
        let obtained = 0;
        let max = 0;
        let absentCount = 0;
        const subjects = c.subjects.map((cs) => {
          // Passing marks follow the exam's minimum pass percentage, not stored per-subject values.
          const s = { ...cs, passingMarks: cs.gradeOnly ? 0 : passingMarksFor(cs, passPct) };
          const m = g.marks.find(
            (x) => String(x.class) === cid && x.subjectKey === s.nameKey && String(x.student) === String(r.student),
          );
          const base = {
            subjectKey: s.nameKey, subjectName: s.name, maxMarks: s.maxMarks, passingMarks: s.passingMarks,
            internalMax: s.internalMax || 0, oralMax: s.oralMax || 0, gradeOnly: !!s.gradeOnly,
          };
          const absent = m.attendance === "absent";
          if (s.gradeOnly) {
            // Grade-only: never part of totals, percentage or the Incomplete rule.
            return absent
              ? { ...base, attendance: "absent", marks: null, grade: null, result: "absent", percentage: null }
              : { ...base, attendance: "present", marks: null, grade: m.grade, result: "graded", percentage: null };
          }
          max += s.maxMarks;
          if (absent) {
            absentCount++;
            return { ...base, attendance: "absent", marks: null, result: "absent", percentage: null };
          }
          obtained += m.marks;
          return {
            ...base, attendance: "present", marks: m.marks,
            writtenMarks: m.writtenMarks ?? null, internalMarks: m.internalMarks ?? null, oralMarks: m.oralMarks ?? null,
            result: subjectResult(s, m),
            percentage: s.maxMarks ? round2((m.marks / s.maxMarks) * 100) : null,
          };
        });
        const complete = absentCount === 0;
        docs.push({
          exam: exam._id, class: c.class._id, student: r.student, version, status: "prepared",
          rollNumber: r.rollNumber, scholarNumber: r.scholarNumber, studentName: r.studentName,
          subjects, absentCount, overallComplete: complete, passPercentage: passPct,
          totalObtained: complete ? round2(obtained) : null,
          totalMax: complete ? max : null,
          percentage: complete && max ? round2((obtained / max) * 100) : null,
          calculatedBy: user._id,
        });
      }
    }
    return { docs };
  }

  // ── per-class state ─────────────────────────────────────────────────────
  // A class's current results are its non-superseded ExamResult rows. Older
  // exam-wide results follow the same rule (withdrawing supersedes them), so
  // existing data reads the same way.
  async _states(exam) {
    const rows = await ExamResult.aggregate([
      { $match: { exam: exam._id, status: { $in: ["prepared", "published"] } } },
      {
        $group: {
          _id: "$class",
          students: { $sum: 1 },
          published: { $sum: { $cond: [{ $eq: ["$status", "published"] }, 1, 0] } },
          version: { $max: "$version" },
          publishedAt: { $max: "$publishedAt" },
        },
      },
    ]);
    const map = new Map();
    for (const r of rows) map.set(String(r._id), classState(r));
    return map;
  }

  async _maxVersion(exam, classId) {
    const last = await ExamResult.findOne({ exam: exam._id, class: classId }).sort({ version: -1 }).select("version").lean();
    return last?.version || 0;
  }

  _classIdOf(exam, classId) {
    if (!mongoose.isValidObjectId(classId)) throwError("Invalid class ID", 400);
    return String(classId);
  }

  async _configFor(exam, classId) {
    const cfg = await ExamClassConfig.findOne({ exam: exam._id, class: classId }).select("_id").lean();
    if (!cfg) throwError("This class is not part of the examination", 404);
  }

  _requireOpen(exam) {
    if (!RESULT_STATUSES.includes(exam.status)) {
      throwError(
        `Results cannot be handled while the examination is ${EXAM_STATUS_LABELS[exam.status]}. Marks entry must have started.`,
        409,
      );
    }
  }

  // Keeps the examination's overall status in step with its classes:
  // every class published → Published; every class calculated → Prepared;
  // every class submitted → Marks Submitted; otherwise Marks Entry In Progress.
  async _syncExam(examId, user, reason) {
    const exam = await Exam.findById(examId);
    if (!exam || !RESULT_STATUSES.includes(exam.status)) return exam?.status;
    const [configs, subs] = await Promise.all([
      ExamClassConfig.find({ exam: exam._id }).select("class").lean(),
      ExamMarksSubmission.find({ exam: exam._id }).select("class status").lean(),
    ]);
    const states = await this._states(exam);
    const next = rollupStatus(
      configs.map((c) => ({
        state: states.get(String(c.class))?.state || "none",
        submitted: ["submitted", "locked"].includes(subs.find((x) => String(x.class) === String(c.class))?.status),
      })),
    );
    if (next === exam.status) return exam.status;
    const now = new Date();
    const set = { status: next };
    if (next === EXAM_STATUS.RESULTS_PUBLISHED) {
      set.resultsPublishedAt = now;
      set.resultsPublishedBy = user._id;
    } else {
      set.resultsPublishedAt = null;
      set.resultsPublishedBy = null;
    }
    const maxV = [...states.values()].reduce((a, c) => Math.max(a, c.version), exam.resultsVersion || 0);
    set.resultsVersion = maxV;
    await Exam.findOneAndUpdate(
      { _id: exam._id, status: exam.status },
      { $set: set, $push: { statusHistory: { from: exam.status, to: next, by: user._id, byName: user.name, reason, at: now } } },
    );
    return next;
  }

  async validate(examId) {
    const exam = await this._exam(examId);
    await exam.populate("session", "name");
    const check = this._check(await this._gather(exam));
    const states = await this._states(exam);
    const classes = check.classes.map((c) => {
      const st = states.get(String(c.class._id));
      return {
        ...c,
        locked: c.submissionStatus === "locked",
        state: st?.state || "none", // none | prepared | published
        version: st?.version || 0,
        publishedAt: st?.publishedAt || null,
      };
    });
    return {
      exam: { _id: exam._id, name: exam.name, status: exam.status, resultsVersion: exam.resultsVersion },
      classes,
      ready: check.ready,
      noClasses: check.noClasses,
      statusOk: RESULT_STATUSES.includes(exam.status),
    };
  }

  // ── calculate one class (marks must be approved and locked) ─────────────
  async calculateClass(examId, classId, user, req) {
    const exam = await this._exam(examId);
    this._classIdOf(exam, classId);
    this._requireOpen(exam);
    await this._configFor(exam, classId);
    const states = await this._states(exam);
    if (states.has(String(classId))) {
      throwError("Results for this class already exist. Withdraw them first to calculate again.", 409);
    }
    await exam.populate("session", "name");
    const g = await this._gather(exam, classId);
    const check = this._check(g);
    const c = check.classes[0];
    if (!c || !c.ready) {
      throwError("Marks are incomplete or not locked for this class. Fix the listed issues and try again.", 409);
    }
    const version = (await this._maxVersion(exam, classId)) + 1;
    const { docs } = this._build(g, check, exam, user, () => version);
    if (docs.length === 0) throwError("There are no students to calculate results for", 409);
    try {
      await ExamResult.insertMany(docs, { ordered: true });
    } catch (err) {
      await ExamResult.deleteMany({ exam: exam._id, class: classId, version });
      if (err.code === 11000) throwError("Results were calculated by someone else at the same time. Reload.", 409);
      throw err;
    }
    await logExamAudit({
      exam: exam._id, classId, action: "RESULTS_CALCULATED", user, req,
      after: { version, students: docs.length },
    });
    const examStatus = await this._syncExam(exam._id, user, `Results calculated for ${c.class.name} ${c.class.section || ""}`.trim());
    return { version, students: docs.length, examStatus };
  }

  async publishSummary(examId, classId) {
    const exam = await this._exam(examId);
    this._classIdOf(exam, classId);
    await exam.populate("session", "name");
    const states = await this._states(exam);
    if (states.get(String(classId))?.state !== "prepared") {
      throwError("This class has no prepared results to publish", 409);
    }
    const check = this._check(await this._gather(exam, classId));
    const docs = await ExamResult.find({ exam: exam._id, class: classId, status: "prepared" }).lean();
    const c = check.classes[0];
    return {
      exam: { _id: exam._id, name: exam.name, version: states.get(String(classId)).version },
      class: c.class,
      ready: !!c?.ready,
      checks: c ? [c] : [],
      students: docs.length,
      absentRecords: c?.absentRecords || 0,
      overallIncomplete: docs.filter((d) => !d.overallComplete).length,
    };
  }

  async publishClass(examId, classId, user, req) {
    const exam = await this._exam(examId);
    this._classIdOf(exam, classId);
    this._requireOpen(exam);
    await exam.populate("session", "name");
    const states = await this._states(exam);
    if (states.get(String(classId))?.state !== "prepared") {
      throwError("This class has no prepared results to publish", 409);
    }
    const check = this._check(await this._gather(exam, classId));
    if (!check.classes[0]?.ready) throwError("Marks are no longer complete and locked. Review the checks.", 409);
    const now = new Date();
    const res = await ExamResult.updateMany(
      { exam: exam._id, class: classId, status: "prepared" },
      { $set: { status: "published", publishedAt: now } },
    );
    await logExamAudit({
      exam: exam._id, classId, action: "RESULTS_PUBLISHED", user, req,
      after: { students: res.modifiedCount ?? res.nModified ?? 0 },
    });
    const examStatus = await this._syncExam(exam._id, user, "Class results published");
    return { students: res.modifiedCount ?? res.nModified ?? 0, examStatus };
  }

  // Close = hide a class's published results from the class teacher (and report
  // cards) without recalculating. Opening again is publishClass.
  async closeClass(examId, classId, user, req) {
    const exam = await this._exam(examId);
    this._classIdOf(exam, classId);
    this._requireOpen(exam);
    const states = await this._states(exam);
    if (states.get(String(classId))?.state !== "published") {
      throwError("This class has no open (published) results to close", 409);
    }
    const res = await ExamResult.updateMany(
      { exam: exam._id, class: classId, status: "published" },
      { $set: { status: "prepared", publishedAt: null } },
    );
    await logExamAudit({
      exam: exam._id, classId, action: "RESULTS_CLOSED", user, req,
      after: { students: res.modifiedCount ?? res.nModified ?? 0 },
    });
    const examStatus = await this._syncExam(exam._id, user, "Class results closed");
    return { students: res.modifiedCount ?? res.nModified ?? 0, examStatus };
  }

  // Controlled correction path for one class: its results are kept as a
  // superseded version; marks can then be unlocked, corrected, locked and the
  // class recalculated. Other classes are not touched.
  async withdrawClass(examId, classId, { reason }, user, req) {
    const exam = await this._exam(examId);
    this._classIdOf(exam, classId);
    const states = await this._states(exam);
    const st = states.get(String(classId));
    if (!st) throwError("This class has no prepared or published results to withdraw", 409);
    await ExamResult.updateMany(
      { exam: exam._id, class: classId, status: { $in: ["prepared", "published"] } },
      { $set: { status: "superseded" } },
    );
    await logExamAudit({
      exam: exam._id, classId, action: "RESULTS_WITHDRAWN", user, req, reason: reason.trim(),
      before: { classState: st.state, version: st.version },
      after: { classState: "none" },
    });
    const examStatus = await this._syncExam(exam._id, user, `Results withdrawn: ${reason.trim()}`);
    return { examStatus };
  }

  // Exam-wide shortcuts (kept for older callers): act on every class that can.
  async calculate(examId, user, req) {
    const v = await this.validate(examId);
    let done = 0;
    let students = 0;
    for (const c of v.classes) {
      if (c.state !== "none" || !c.ready) continue;
      const r = await this.calculateClass(examId, c.class._id, user, req);
      done += 1;
      students += r.students;
    }
    if (done === 0) throwError("No class is ready for calculation (marks must be locked with no issues).", 409);
    return { classes: done, students };
  }

  async publish(examId, user, req) {
    const v = await this.validate(examId);
    let done = 0;
    let students = 0;
    for (const c of v.classes) {
      if (c.state !== "prepared" || !c.ready) continue;
      const r = await this.publishClass(examId, c.class._id, user, req);
      done += 1;
      students += r.students;
    }
    if (done === 0) throwError("There are no prepared class results to publish", 409);
    return { classes: done, students };
  }

  async withdraw(examId, body, user, req) {
    const v = await this.validate(examId);
    let done = 0;
    for (const c of v.classes) {
      if (c.state === "none") continue;
      await this.withdrawClass(examId, c.class._id, body, user, req);
      done += 1;
    }
    if (done === 0) throwError("There are no prepared or published results to withdraw", 409);
    return { classes: done };
  }

  _classSummary(docs) {
    const subj = new Map();
    let incomplete = 0;
    for (const d of docs) {
      if (!d.overallComplete) incomplete++;
      for (const s of d.subjects) {
        const e = subj.get(s.subjectKey) || { key: s.subjectKey, name: s.subjectName, pass: 0, fail: 0, absent: 0 };
        if (s.result in e) e[s.result]++;
        subj.set(s.subjectKey, e);
      }
    }
    return { students: docs.length, overallIncomplete: incomplete, subjects: [...subj.values()] };
  }

  async list(examId, classId) {
    const exam = await this._exam(examId);
    const docs = await ExamResult.find({ exam: exam._id, status: { $in: ["prepared", "published"] } })
      .populate("class", "name section displayOrder")
      .lean();
    if (docs.length === 0) throwError("Results have not been calculated yet", 409);
    const byClass = new Map();
    for (const d of docs) {
      const k = String(d.class?._id);
      if (!byClass.has(k)) byClass.set(k, { class: d.class, docs: [] });
      byClass.get(k).docs.push(d);
    }
    const classes = [...byClass.values()]
      .filter((c) => c.class)
      .sort((a, b) => (a.class.displayOrder ?? 0) - (b.class.displayOrder ?? 0))
      .map((c) => ({
        class: { _id: c.class._id, name: c.class.name, section: c.class.section },
        state: c.docs.every((d) => d.status === "published") ? "published" : "prepared",
        summary: this._classSummary(c.docs),
        students: classId && String(c.class._id) === String(classId)
          ? c.docs.sort((a, b) => a.rollNumber - b.rollNumber)
          : undefined,
      }));
    return {
      exam: { _id: exam._id, name: exam.name, status: exam.status, version: exam.resultsVersion, publishedAt: exam.resultsPublishedAt },
      classes,
    };
  }

  // Class teacher: own class only, and only once that class is published.
  async mine(user, examId) {
    const classId = await getTeacherClassId(user);
    const exam = await this._exam(examId);
    await assertResultNotClosed(exam._id, classId);
    const docs = await ExamResult.find({ exam: exam._id, class: classId, status: "published" })
      .sort({ rollNumber: 1 })
      .lean();
    if (docs.length === 0) throwError("Results have not been published", 409);
    return {
      exam: { _id: exam._id, name: exam.name, publishedAt: docs[0].publishedAt },
      summary: this._classSummary(docs),
      students: docs,
    };
  }
}

// Pure helpers (unit tested without a database).
const RESULT_STATUSES = [
  EXAM_STATUS.MARKS_ENTRY_IN_PROGRESS,
  EXAM_STATUS.MARKS_SUBMITTED,
  EXAM_STATUS.RESULTS_PREPARED,
  EXAM_STATUS.RESULTS_PUBLISHED,
];

/** {students, published, version, publishedAt} of one class -> state. */
function classState(r) {
  return {
    state: r.published >= r.students ? "published" : "prepared",
    students: r.students,
    version: r.version || 0,
    publishedAt: r.publishedAt || null,
  };
}

/** Overall exam status from its classes: [{state:'none'|'prepared'|'published', submitted}] */
function rollupStatus(classes) {
  if (classes.length === 0) return EXAM_STATUS.MARKS_ENTRY_IN_PROGRESS;
  if (classes.every((c) => c.state === "published")) return EXAM_STATUS.RESULTS_PUBLISHED;
  if (classes.every((c) => c.state !== "none")) return EXAM_STATUS.RESULTS_PREPARED;
  if (classes.every((c) => c.state !== "none" || c.submitted)) return EXAM_STATUS.MARKS_SUBMITTED;
  return EXAM_STATUS.MARKS_ENTRY_IN_PROGRESS;
}

module.exports = new ExamResultService();
module.exports.rollupStatus = rollupStatus;
module.exports.classState = classState;
