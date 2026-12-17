"use strict";

const Student = require("../models/Student.model");
const Attendance = require("../models/Attendance.model");
const AcademicSession = require("../models/AcademicSession.model");
const Exam = require("../models/exam/Exam.model");
const ExamResult = require("../models/exam/ExamResult.model");
const mongoose = require("mongoose");

const throwError = (message, statusCode = 400) => {
  throw Object.assign(new Error(message), { statusCode });
};

const { overallFromPercentage } = require("./exam/examMarksRules");
const MAX_RANK = 10; // same rule as the result sheets: positions 1-10 only
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** PASS / FAIL / INCOMPLETE from one result's subjects (grade-only subjects do not count). */
const overall = (subjects, percentage, passPercentage) =>
  overallFromPercentage(percentage, subjects.some((s) => !s.gradeOnly && s.result === "absent"), passPercentage);

/** Equal percentages share a rank; only positions 1-10 are given. */
const rankMap = (results) => {
  const scored = results.filter((r) => r.overallComplete && r.percentage != null).sort((a, b) => b.percentage - a.percentage);
  const out = new Map();
  let rank = 0;
  scored.forEach((r, i) => {
    if (i === 0 || r.percentage !== scored[i - 1].percentage) rank = i + 1;
    if (rank <= MAX_RANK) out.set(String(r.student), rank);
  });
  return out;
};

/** Month-by-month attendance for one session record. */
const monthWise = (records, session) => {
  const byMonth = new Map();
  for (const r of records) {
    const d = new Date(r.date);
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    const m = byMonth.get(key) || { present: 0, absent: 0 };
    if (r.status === "Present") m.present += 1;
    else if (r.status === "Absent") m.absent += 1;
    byMonth.set(key, m);
  }
  const start = new Date(session?.startDate || records[0]?.date || Date.now());
  const end = new Date(Math.min(new Date(session?.endDate || Date.now()).getTime(), Date.now()));
  const months = [];
  for (let d = new Date(start.getFullYear(), start.getMonth(), 1); d <= end; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
    const m = byMonth.get(`${d.getFullYear()}-${d.getMonth()}`);
    const total = m ? m.present + m.absent : 0;
    months.push({
      month: `${MONTHS[d.getMonth()]} ${d.getFullYear()}`,
      working: total,
      present: m?.present || 0,
      absent: m?.absent || 0,
      percentage: total ? Math.round(((m.present / total) * 1000)) / 10 : null,
    });
  }
  return months;
};

class StudentProfileService {
  async getReport(studentId, { sessionId } = {}) {
    if (!mongoose.isValidObjectId(studentId)) throwError("Invalid student", 400);
    const base = await Student.findById(studentId).lean();
    if (!base) throwError("Student not found", 404);

    // The same scholar number is one student across sessions (promotion keeps it).
    const records = await Student.find({ scholarNumber: base.scholarNumber })
      .populate("class", "name section")
      .populate("session", "name startDate endDate isActive")
      .lean();
    records.sort((a, b) => new Date(b.session?.startDate || 0) - new Date(a.session?.startDate || 0));
    const sessions = records.map((r) => ({ sessionId: String(r.session?._id), name: r.session?.name || "", studentId: String(r._id), class: r.class ? `${r.class.name}${r.class.section ? ` - ${r.class.section}` : ""}` : "" }));
    const rec = records.find((r) => String(r.session?._id) === String(sessionId)) || records.find((r) => String(r._id) === String(studentId)) || records[0];

    // ── attendance ──
    const att = await Attendance.find({ student: rec._id }).select("date status").sort("date").lean();
    const months = monthWise(att, rec.session);
    const present = att.filter((a) => a.status === "Present").length;
    const absent = att.filter((a) => a.status === "Absent").length;
    const attendance = {
      months,
      totals: { working: present + absent, present, absent, percentage: present + absent ? Math.round((present / (present + absent)) * 1000) / 10 : null },
    };

    // ── examinations (published results only) ──
    const mine = await ExamResult.find({ student: rec._id, status: "published" }).populate("class", "name section").lean();
    const exams = await Exam.find({ _id: { $in: mine.map((r) => r.exam) } }).lean();
    const examById = new Map(exams.map((e) => [String(e._id), e]));
    const peers = mine.length
      ? await ExamResult.find({ exam: { $in: mine.map((r) => r.exam) }, class: { $in: mine.map((r) => r.class?._id) }, status: "published" })
          .select("exam class student overallComplete percentage")
          .lean()
      : [];
    const peerGroups = new Map();
    for (const p of peers) {
      const k = `${p.exam}|${p.class}`;
      if (!peerGroups.has(k)) peerGroups.set(k, []);
      peerGroups.get(k).push(p);
    }
    const examRows = mine
      .map((r) => {
        const e = examById.get(String(r.exam));
        const group = peerGroups.get(`${r.exam}|${r.class?._id}`) || [];
        return {
          examId: String(r.exam),
          exam: e?.name || "",
          type: e?.type || "",
          startDate: e?.startDate || null,
          class: r.class ? `${r.class.name}${r.class.section ? ` - ${r.class.section}` : ""}` : "",
          rollNumber: r.rollNumber,
          subjects: r.subjects.map((s) => ({
            name: s.subjectName,
            maxMarks: s.maxMarks,
            passingMarks: s.passingMarks,
            written: s.writtenMarks,
            internal: s.internalMarks,
            oral: s.oralMarks,
            marks: s.marks,
            grade: s.grade,
            gradeOnly: s.gradeOnly,
            result: s.result,
            percentage: s.percentage,
          })),
          totalObtained: r.overallComplete ? r.totalObtained : null,
          totalMax: r.totalMax,
          percentage: r.overallComplete ? r.percentage : null,
          result: overall(r.subjects, r.percentage, r.passPercentage),
          rank: rankMap(group).get(String(r.student)) || null,
          classStrength: group.length,
        };
      })
      .sort((a, b) => new Date(a.startDate || 0) - new Date(b.startDate || 0));

    // Sessions the student has exam results in (for a quick "all sessions" overview).
    return {
      student: {
        _id: String(rec._id),
        scholarNumber: rec.scholarNumber,
        name: rec.name,
        fatherName: rec.fatherName,
        motherName: rec.motherName,
        mobile: rec.mobile,
        alternateMobile: rec.alternateMobile,
        dob: rec.dob,
        gender: rec.gender,
        address: rec.address,
        photo: rec.photo,
        class: rec.class ? `${rec.class.name}${rec.class.section ? ` - ${rec.class.section}` : ""}` : "",
        section: rec.section,
        session: rec.session?.name || "",
        admissionDate: rec.admissionDate,
        status: rec.status,
        bloodGroup: rec.bloodGroup,
        category: rec.category,
        religion: rec.religion,
        aadharNumber: rec.aadharNumber,
        penNumber: rec.penNumber,
        samagraId: rec.samagraId,
        apaarId: rec.apaarId,
      },
      sessionId: String(rec.session?._id),
      sessions,
      attendance,
      exams: examRows,
      // No fees module exists yet; the page shows a placeholder until one does.
      fees: { available: false },
    };
  }
}

module.exports = new StudentProfileService();
module.exports._internals = { overall, rankMap, monthWise };
