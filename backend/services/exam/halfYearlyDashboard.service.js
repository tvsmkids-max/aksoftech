"use strict";

// Half-Yearly academic dashboard: one self-contained HTML page built from the
// live half-yearly exam results and attendance. Read-only — nothing is written.
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const Exam = require("../../models/exam/Exam.model");
const ExamResult = require("../../models/exam/ExamResult.model");
const Attendance = require("../../models/Attendance.model");
const AcademicSession = require("../../models/AcademicSession.model");
const Class = require("../../models/Class.model");
const Settings = require("../../models/Settings.model");
const { EXAM_TYPES } = require("../../constants/examStatus");

const TEMPLATE = path.join(__dirname, "../../templates/halfYearlyDashboard.html");
const GRADES = ["A+", "A", "B", "C", "D", "F"];

const r1 = (v) => (v === null || v === undefined || Number.isNaN(v) ? null : Math.round(v * 10) / 10);
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const isNum = (v) => typeof v === "number" && Number.isFinite(v);

const gradeOf = (p) => (p >= 90 ? "A+" : p >= 80 ? "A" : p >= 70 ? "B" : p >= 60 ? "C" : p >= 50 ? "D" : "F");

const classLabel = (c) => `${c.name}${c.section ? ` - ${c.section}` : ""}`;
const classShort = (c) =>
  `${String(c.name).replace(/nursery/i, "Nur").replace(/\./g, "").replace(/\s+/g, "")}${c.section ? `-${c.section}` : ""}`;

const throwError = (message, statusCode = 400) => {
  throw Object.assign(new Error(message), { statusCode });
};

/** Latest non-superseded result per student. */
function latestPerStudent(results) {
  const best = new Map();
  for (const r of results) {
    const k = String(r.student);
    const cur = best.get(k);
    if (!cur || r.version > cur.version) best.set(k, r);
  }
  return [...best.values()];
}

/** Subject statistics for one class (written vs oral/internal, combined). */
function subjectStats(rows) {
  const order = [];
  const by = new Map();
  for (const r of rows) {
    for (const s of r.subjects || []) {
      if (s.gradeOnly || s.attendance !== "present" || !isNum(s.marks) || !(s.maxMarks > 0)) continue;
      if (!by.has(s.subjectName)) { by.set(s.subjectName, []); order.push(s.subjectName); }
      by.get(s.subjectName).push(s);
    }
  }
  return order.map((subject) => {
    const list = by.get(subject);
    const oMax = (list[0].internalMax || 0) + (list[0].oralMax || 0);
    const wMax = list[0].maxMarks - oMax;
    const oralOf = (s) => (s.internalMarks || 0) + (s.oralMarks || 0);
    const wOf = (s) => (isNum(s.writtenMarks) ? s.writtenMarks : s.marks - oralOf(s));
    const wMean = avg(list.map(wOf));
    const oMean = oMax > 0 ? avg(list.map(oralOf)) : null;
    return {
      subject,
      w_mean: r1(wMean), w_max: wMax, w_pct: wMax > 0 ? r1((100 * wMean) / wMax) : null,
      o_mean: oMax > 0 ? r1(oMean) : null, o_max: oMax, o_pct: oMax > 0 ? r1((100 * oMean) / oMax) : null,
      combined_pct: r1(avg(list.map((s) => (isNum(s.percentage) ? s.percentage : (100 * s.marks) / s.maxMarks)))),
      n: list.length,
    };
  });
}

/**
 * Pure builder (no database): turns results + attendance into the data object
 * the dashboard page reads.
 *  classes: [{ _id, name, section, displayOrder }]
 *  results: latest ExamResult rows
 *  attendance: Map(studentId -> days present), workingDays: number
 */
function buildData({ classes, results, attendance, workingDays, meta }) {
  const att = (id) => (attendance.get(String(id)) ?? 0);
  const byClass = new Map();
  for (const r of results) {
    const k = String(r.class);
    if (!byClass.has(k)) byClass.set(k, []);
    byClass.get(k).push(r);
  }
  const ordered = [...classes]
    .filter((c) => byClass.has(String(c._id)))
    .sort((a, b) => (a.displayOrder || 0) - (b.displayOrder || 0) || classLabel(a).localeCompare(classLabel(b), undefined, { numeric: true }));

  const students = [];
  const subjects = {};
  const classRows = [];
  let incomplete = 0;
  const schoolGrades = Object.fromEntries(GRADES.map((g) => [g, 0]));

  for (const c of ordered) {
    const label = classLabel(c);
    const rows = byClass.get(String(c._id));
    const done = rows.filter((r) => r.overallComplete && isNum(r.percentage));
    incomplete += rows.length - done.length;
    const list = done.map((r) => {
      const pct = r1(r.percentage);
      return { name: r.studentName || "", scholar: r.scholarNumber || "", cls: label, pct, grade: gradeOf(pct), att: att(r.student) };
    });
    students.push(...list);
    const gd = Object.fromEntries(GRADES.map((g) => [g, 0]));
    list.forEach((s) => { gd[s.grade]++; schoolGrades[s.grade]++; });
    const top = [...list].sort((a, b) => b.pct - a.pct)[0];
    const fails = list.filter((s) => s.pct < 50).length;
    const attAvg = list.length ? avg(list.map((s) => s.att)) : null;
    subjects[label] = subjectStats(rows);
    classRows.push({
      cls: label, short: classShort(c), total: list.length,
      avg: list.length ? r1(avg(list.map((s) => s.pct))) : null,
      pass_rate: list.length ? r1((100 * (list.length - fails)) / list.length) : null,
      fail_count: fails,
      att_avg: attAvg === null ? null : r1(attAvg),
      att_pct: attAvg === null || !workingDays ? null : r1((100 * attAvg) / workingDays),
      topper_name: top?.name || "", topper_pct: top ? top.pct : null,
      grade_dist: gd,
      students: list,
    });
  }

  const at_risk = students
    .map((s) => {
      const p = workingDays ? (100 * s.att) / workingDays : null;
      const flags = [];
      if (s.pct < 50) flags.push("Failed"); else if (s.pct < 60) flags.push("Below 60%");
      if (p !== null && p < 60) flags.push("Critical attendance"); else if (p !== null && p < 75) flags.push("Low attendance");
      return { ...s, flags };
    })
    .filter((s) => s.flags.length)
    .sort((a, b) => a.pct - b.pct);

  const failed = students.filter((s) => s.pct < 50).length;
  const classesWithData = classRows.filter((c) => c.total > 0);
  return {
    meta,
    school: {
      total: students.length,
      avg: students.length ? r1(avg(students.map((s) => s.pct))) : null,
      a_plus: schoolGrades["A+"],
      failed,
      pass_rate: students.length ? r1((100 * (students.length - failed)) / students.length) : null,
      att_avg: students.length ? r1(avg(students.map((s) => s.att))) : null,
      working_days: workingDays,
      classes: classesWithData.length,
      grade_dist: schoolGrades,
      incomplete,
    },
    classes: classesWithData,
    students,
    subjects,
    at_risk,
  };
}

const htmlEscape = (v) => String(v ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
const jsonForScript = (o) => JSON.stringify(o).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

/** Fills the HTML template. The data is embedded as JSON; text is HTML-escaped. */
function render(data) {
  const tpl = fs.readFileSync(TEMPLATE, "utf8");
  const m = data.meta;
  const map = {
    "{{TITLE}}": `${m.school} — ${m.exam} Dashboard`, "{{SCHOOL}}": m.school, "{{SESSION}}": m.session,
    "{{EXAM}}": m.exam, "{{RANGE}}": m.range, "{{GENERATED}}": m.generated,
  };
  let out = tpl.replace("/*__DATA__*/null", () => jsonForScript(data));
  for (const [k, v] of Object.entries(map)) out = out.split(k).join(htmlEscape(v));
  return out;
}

const rangeOf = (classes) => {
  if (!classes.length) return "";
  return `${classes[0].cls.replace(/ - .*/, "")} to ${classes[classes.length - 1].cls.replace(/ - .*/, "")}`;
};

/** Reads the database (read-only) and returns { html, meta, exams }. */
async function generate({ sessionId, examId } = {}) {
  for (const id of [sessionId, examId]) if (id && !mongoose.isValidObjectId(id)) throwError("Invalid id");
  const session = sessionId ? await AcademicSession.findById(sessionId).lean() : await AcademicSession.findOne({ isActive: true }).lean();
  if (!session) throwError("No academic session found", 404);
  const exams = await Exam.find({ session: session._id, examType: EXAM_TYPES.HALF_YEARLY }).sort({ createdAt: -1 }).select("name status").lean();
  const exam = examId ? exams.find((e) => String(e._id) === String(examId)) : exams[0];
  if (!exam) throwError(`No Half-Yearly exam found for session ${session.name}`, 404);

  const all = await ExamResult.find({ exam: exam._id, status: { $ne: "superseded" } })
    .select("class student version status studentName scholarNumber overallComplete percentage subjects")
    .lean();
  if (!all.length) throwError("Half-Yearly results are not calculated yet. Calculate results first.", 404);
  const results = latestPerStudent(all);
  const unpublished = results.filter((r) => r.status !== "published").length;

  const studentIds = results.map((r) => r.student);
  const [att, dates, classes, settings] = await Promise.all([
    Attendance.aggregate([
      { $match: { session: session._id, student: { $in: studentIds }, status: "Present" } },
      { $group: { _id: "$student", n: { $sum: 1 } } },
    ]),
    Attendance.distinct("date", { session: session._id }),
    Class.find({ _id: { $in: [...new Set(results.map((r) => String(r.class)))] } }).select("name section displayOrder").lean(),
    Settings.findOne().select("schoolName").lean().catch(() => null),
  ]);
  const workingDays = new Set(dates.map((d) => new Date(d).toISOString().slice(0, 10))).size;
  const attendance = new Map(att.map((a) => [String(a._id), a.n]));

  const meta = {
    school: settings?.schoolName || "School Academic",
    session: session.name, exam: exam.name, examId: String(exam._id),
    generated: new Date().toISOString().slice(0, 10), unpublished,
    range: "", 
  };
  const data = buildData({ classes, results, attendance, workingDays, meta });
  data.meta.range = rangeOf(data.classes);
  return {
    html: render(data),
    meta: data.meta,
    exams: exams.map((e) => ({ id: String(e._id), name: e.name })),
    filename: `half-yearly-dashboard-${session.name}.html`,
  };
}

module.exports = { generate, buildData, render, gradeOf, latestPerStudent, subjectStats };
