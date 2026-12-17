"use strict";

// Read-only exam data for external API keys.
// Only PUBLISHED results are ever shared. Marks that are still being entered are never reachable here.
// Toppers follow the school's own rule: top 10 by Annual percentage, only after the Admin approved them.

const Exam = require("../models/exam/Exam.model");
const ExamResult = require("../models/exam/ExamResult.model");
const ExamRankApproval = require("../models/exam/ExamRankApproval.model");
const ExamTimetableEntry = require("../models/exam/ExamTimetableEntry.model");
const Class = require("../models/Class.model");
const Student = require("../models/Student.model");
const { EXAM_STATUS_LABELS } = require("../constants/examStatus");
const { oid, text } = require("../utils/safeId");
const externalApi = require("./externalApi.service");

const MAX_RANK = 10;
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const { PASS_PERCENTAGE } = require("./exam/examMarksRules");
const fail = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const label = (c) => (c ? `${c.name}${c.section ? ` - ${c.section}` : ""}` : "");

const subjectOut = (s) => ({
  subject: s.subjectName,
  maxMarks: s.maxMarks,
  marks: s.attendance === "absent" ? null : s.gradeOnly ? null : s.marks,
  grade: s.gradeOnly ? s.grade : null,
  result: s.result,
});

class ExternalExamService {
  async _exam(examId) {
    const id = oid(examId, "examId");
    if (!id) throw fail("examId is required.");
    const exam = await Exam.findById(id).select("name examType status startDate endDate session resultsPublishedAt").lean();
    if (!exam) throw fail("Examination not found.", 404);
    return exam;
  }

  /** Exams of a session, with dates and whether results are out. */
  async listExams({ sessionId }) {
    const session = await externalApi._resolveSession(oid(sessionId, "sessionId"));
    const exams = await Exam.find({ session: session._id }).select("name examType status startDate endDate resultsPublishedAt").sort({ startDate: 1, createdAt: 1 }).lean();
    const published = await ExamResult.aggregate([
      { $match: { exam: { $in: exams.map((e) => e._id) }, status: "published" } },
      { $group: { _id: { exam: "$exam", class: "$class" } } },
      { $group: { _id: "$_id.exam", classes: { $sum: 1 } } },
    ]);
    const pub = new Map(published.map((p) => [String(p._id), p.classes]));
    return {
      session: { _id: session._id, name: session.name },
      exams: exams.map((e) => ({
        _id: e._id,
        name: e.name,
        type: e.examType,
        status: EXAM_STATUS_LABELS[e.status] || e.status,
        startDate: e.startDate,
        endDate: e.endDate,
        classesWithPublishedResults: pub.get(String(e._id)) || 0,
        resultsPublishedAt: e.resultsPublishedAt,
      })),
    };
  }

  async getSchedule(examId) {
    const exam = await this._exam(examId);
    const rows = await ExamTimetableEntry.find({ exam: exam._id }).populate("class", "name section displayOrder").sort({ date: 1 }).lean();
    const byClass = new Map();
    for (const r of rows) {
      if (!r.class) continue;
      const k = String(r.class._id);
      if (!byClass.has(k)) byClass.set(k, { classId: r.class._id, class: label(r.class), order: r.class.displayOrder ?? 0, papers: [] });
      byClass.get(k).papers.push({ date: r.date, subject: r.subjectName });
    }
    return {
      exam: { _id: exam._id, name: exam.name, status: EXAM_STATUS_LABELS[exam.status] || exam.status, startDate: exam.startDate, endDate: exam.endDate },
      schedule: [...byClass.values()].sort((a, b) => a.order - b.order).map(({ order, ...c }) => c),
    };
  }

  async _published(exam, classId) {
    const filter = { exam: exam._id, status: "published" };
    if (classId) filter.class = classId;
    return ExamResult.find(filter).populate("class", "name section displayOrder").lean();
  }

  /** Per class: how many appeared, pass %, average, highest, and each subject's pass rate. */
  async getSummary({ examId, classId }) {
    const exam = await this._exam(examId);
    const cid = oid(classId, "classId");
    const docs = (await this._published(exam, cid)).filter((d) => d.class);
    const byClass = new Map();
    for (const d of docs) {
      const k = String(d.class._id);
      if (!byClass.has(k)) byClass.set(k, { cls: d.class, docs: [] });
      byClass.get(k).docs.push(d);
    }
    const classes = [...byClass.values()]
      .sort((a, b) => (a.cls.displayOrder ?? 0) - (b.cls.displayOrder ?? 0))
      .map(({ cls, docs: ds }) => {
        const complete = ds.filter((d) => d.overallComplete && d.percentage !== null);
        const passed = complete.filter((d) => d.percentage >= (d.passPercentage || PASS_PERCENTAGE));
        const subj = new Map();
        for (const d of ds) {
          for (const s of d.subjects) {
            const e = subj.get(s.subjectKey) || { subject: s.subjectName, maxMarks: s.maxMarks, appeared: 0, passed: 0, failed: 0, absent: 0, sum: 0, scored: 0, highest: null };
            if (s.result === "absent") e.absent++;
            else {
              e.appeared++;
              if (s.result === "pass") e.passed++;
              if (s.result === "fail") e.failed++;
              if (!s.gradeOnly && typeof s.marks === "number") {
                e.sum += s.marks;
                e.scored++;
                e.highest = e.highest === null ? s.marks : Math.max(e.highest, s.marks);
              }
            }
            subj.set(s.subjectKey, e);
          }
        }
        return {
          classId: cls._id,
          class: label(cls),
          students: ds.length,
          withCompleteResult: complete.length,
          passed: passed.length,
          passPercentage: complete.length ? round2((passed.length / complete.length) * 100) : null,
          averagePercentage: complete.length ? round2(complete.reduce((a, d) => a + d.percentage, 0) / complete.length) : null,
          highestPercentage: complete.length ? Math.max(...complete.map((d) => d.percentage)) : null,
          subjects: [...subj.values()].map(({ sum, scored, ...s }) => ({ ...s, averageMarks: scored ? round2(sum / scored) : null })),
        };
      });
    if (!classes.length) throw fail("No published results for this selection.", 404);
    return { exam: { _id: exam._id, name: exam.name }, classes };
  }

  /** Every student's marks for one class and exam. */
  async getMarks({ examId, classId }) {
    const exam = await this._exam(examId);
    const cid = oid(classId, "classId");
    if (!cid) throw fail("classId is required.");
    const docs = (await this._published(exam, cid)).sort((a, b) => a.rollNumber - b.rollNumber);
    if (!docs.length) throw fail("No published results for this class.", 404);
    return {
      exam: { _id: exam._id, name: exam.name },
      class: { _id: docs[0].class._id, name: label(docs[0].class) },
      students: docs.map((d) => ({
        rollNumber: d.rollNumber,
        scholarNumber: d.scholarNumber,
        name: d.studentName,
        subjects: d.subjects.map(subjectOut),
        totalObtained: d.overallComplete ? d.totalObtained : null,
        totalMax: d.overallComplete ? d.totalMax : null,
        percentage: d.overallComplete ? d.percentage : null,
        overallComplete: d.overallComplete,
      })),
    };
  }

  /** One student's published marks, every exam of the session. */
  async getStudentMarks({ scholarNumber, sessionId, examId }) {
    const sn = text(scholarNumber, "scholarNumber");
    if (!sn) throw fail("scholarNumber is required.");
    const student = await Student.findOne({ scholarNumber: sn }).select("name scholarNumber class").populate("class", "name section").lean();
    if (!student) throw fail("Student not found.", 404);
    const session = await externalApi._resolveSession(oid(sessionId, "sessionId"));
    const examFilter = { session: session._id };
    if (examId) examFilter._id = oid(examId, "examId");
    const exams = await Exam.find(examFilter).select("name examType startDate").sort({ startDate: 1 }).lean();
    const results = await ExamResult.find({ student: student._id, status: "published", exam: { $in: exams.map((e) => e._id) } }).lean();
    const byExam = new Map(results.map((r) => [String(r.exam), r]));
    return {
      student: {
        scholarNumber: student.scholarNumber,
        name: student.name,
        class: student.class ? { classId: student.class._id, name: label(student.class) } : null,
      },
      session: { _id: session._id, name: session.name },
      exams: exams
        .filter((e) => byExam.has(String(e._id)))
        .map((e) => {
          const r = byExam.get(String(e._id));
          return {
            exam: e.name,
            type: e.examType,
            subjects: r.subjects.map(subjectOut),
            totalObtained: r.overallComplete ? r.totalObtained : null,
            totalMax: r.overallComplete ? r.totalMax : null,
            percentage: r.overallComplete ? r.percentage : null,
            overallComplete: r.overallComplete,
          };
        }),
    };
  }

  /** Top 10 of a class by Annual percentage, only when the Admin has approved them for the current results. */
  async getToppers({ classId, sessionId }) {
    const cid = oid(classId, "classId");
    if (!cid) throw fail("classId is required.");
    const session = await externalApi._resolveSession(oid(sessionId, "sessionId"));
    const cls = await Class.findById(cid).select("name section").lean();
    if (!cls) throw fail("Class not found.", 404);
    const empty = { class: { _id: cls._id, name: label(cls) }, session: { _id: session._id, name: session.name }, approved: false, toppers: [] };
    const approval = await ExamRankApproval.findOne({ session: session._id, class: cid }).lean();
    if (!approval) return empty;
    const docs = await ExamResult.find({ exam: approval.annualExam, class: cid, status: "published", version: approval.annualVersion }).lean();
    if (!docs.length) return empty; // results were recalculated after approval
    const scored = docs.filter((d) => d.overallComplete && d.percentage !== null).sort((a, b) => b.percentage - a.percentage);
    const toppers = [];
    let rank = 0;
    scored.forEach((d, i) => {
      if (i === 0 || d.percentage !== scored[i - 1].percentage) rank = i + 1;
      if (rank <= MAX_RANK) toppers.push({ rank, scholarNumber: d.scholarNumber, name: d.studentName, percentage: d.percentage });
    });
    return { ...empty, approved: true, basedOn: "Annual examination", toppers };
  }
}

module.exports = new ExternalExamService();
