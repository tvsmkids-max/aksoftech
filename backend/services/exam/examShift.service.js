"use strict";

const ExamRollNumber = require("../../models/exam/ExamRollNumber.model");
const ExamMarks = require("../../models/exam/ExamMarks.model");
const ExamResult = require("../../models/exam/ExamResult.model");
const ExamReportCardMeta = require("../../models/exam/ExamReportCardMeta.model");
const ExamClassConfig = require("../../models/exam/ExamClassConfig.model");
const { sameClass } = require("../../utils/classLevel");
const { isEntered } = require("./examMarksRules");
const Class = require("../../models/Class.model");
const Student = require("../../models/Student.model");
const logger = require("../../utils/logger");

/**
 * When a student moves between sections of the same class (LKG-A -> LKG-B), their
 * examination records move with them: roll number, entered marks, calculated /
 * published results and report-card fields.
 *
 *  - Roll number: the student gets the next free number in the new section (existing
 *    numbers are never changed or reused). The old number is kept in the history.
 *  - Marks and results: moved only for examinations that are configured for the new
 *    section; they carry the student's new roll number.
 *  - A move to a different class (e.g. LKG -> UKG) leaves earlier exam records in the
 *    old class: they belong to that class's exams.
 *  - Attendance is not touched.
 */
async function moveStudentsExamData({ students, sourceClass, targetClass }) {
  const result = { moved: false, students: 0, marks: 0, results: 0, skippedExams: 0, rolls: new Map() };
  if (!sameClass(sourceClass.name, targetClass.name) || !students.length) return result;

  const ids = students.map((s) => s._id);
  const from = `${sourceClass.name}-${sourceClass.section}`;
  const to = `${targetClass.name}-${targetClass.section}`;

  // 1. Roll numbers: next free numbers in the new section, in the students' old roll order.
  //    A handful of queries for any number of students (a class-wide shift must stay fast).
  const recs = await ExamRollNumber.find({ student: { $in: ids }, class: sourceClass._id })
    .sort({ rollNumber: 1 })
    .select("session rollNumber student")
    .lean();
  const placed = new Map(); // studentId -> new roll number

  // A student who already has a roll number in the new section (e.g. shifted there earlier,
  // before exam records followed students) keeps that number: nothing is overwritten or reused.
  const already = await ExamRollNumber.find({ student: { $in: ids }, class: targetClass._id })
    .select("student rollNumber")
    .lean();
  const alreadyIds = new Set();
  for (const a of already) {
    placed.set(String(a.student), a.rollNumber);
    alreadyIds.add(String(a.student));
  }
  let pending = recs.filter((r) => !alreadyIds.has(String(r.student)));
  for (let attempt = 0; attempt < 4 && pending.length > 0; attempt++) {
    const topBySession = new Map();
    for (const r of pending) {
      const key = String(r.session);
      if (topBySession.has(key)) continue;
      const top = await ExamRollNumber.findOne({ session: r.session, class: targetClass._id })
        .sort({ rollNumber: -1 })
        .select("rollNumber")
        .lean();
      topBySession.set(key, top?.rollNumber || 0);
    }
    const ops = pending.map((r) => {
      const key = String(r.session);
      const next = topBySession.get(key) + 1;
      topBySession.set(key, next);
      placed.set(String(r.student), next);
      return {
        updateOne: {
          // only still-unmoved records: running this twice can never move anything twice
          filter: { _id: r._id, class: sourceClass._id },
          update: {
            $set: { class: targetClass._id, rollNumber: next, source: "late_joiner" },
            $push: { history: { rollNumber: r.rollNumber, changedAt: new Date(), reason: `Shifted from ${from} to ${to}` } },
          },
        },
      };
    });
    try {
      await ExamRollNumber.bulkWrite(ops, { ordered: true });
      pending = [];
    } catch (err) {
      if (err.code !== 11000 && !/E11000/.test(String(err.message))) throw err;
      // A number was taken meanwhile (or part of the batch ran): keep what moved, retry the rest.
      const still = await ExamRollNumber.find({ _id: { $in: pending.map((r) => r._id) }, class: sourceClass._id })
        .sort({ rollNumber: 1 })
        .select("session rollNumber student")
        .lean();
      pending = still;
    }
  }
  for (const r of pending) placed.delete(String(r.student)); // could not be numbered: their exam data stays put
  placed.forEach((roll, sid) => result.rolls.set(sid, roll));

  // 2. Marks and results: only exams the new section has; students whose roll moved (or who had none).
  const movableStudents = ids.filter((id) => !pending.some((r) => String(r.student) === String(id)));
  const examIds = [
    ...new Set([
      ...(await ExamMarks.distinct("exam", { student: { $in: movableStudents }, class: sourceClass._id })),
      ...(await ExamResult.distinct("exam", { student: { $in: movableStudents }, class: sourceClass._id })),
    ].map(String)),
  ];
  const configured = new Set(
    (await ExamClassConfig.find({ class: targetClass._id, exam: { $in: examIds } }).select("exam").lean()).map((c) =>
      String(c.exam),
    ),
  );
  const movable = examIds.filter((id) => configured.has(id));
  result.skippedExams = examIds.length - movable.length;

  if (movable.length > 0 && movableStudents.length > 0) {
    const ops = movableStudents.map((sid) => {
      const roll = placed.get(String(sid));
      return {
        updateMany: {
          filter: { student: sid, class: sourceClass._id, exam: { $in: movable } },
          update: { $set: roll !== undefined ? { class: targetClass._id, rollNumber: roll } : { class: targetClass._id } },
        },
      };
    });
    // ordered:false so one clash never stops the rest of the batch
    const settle = async (model, label) => {
      try {
        const out = await model.bulkWrite(ops, { ordered: false });
        return out.modifiedCount || 0;
      } catch (err) {
        if (err.code !== 11000 && !/E11000/.test(String(err.message))) throw err;
        logger.warn(`[Shift] ${label}: some records already exist in ${to}; merging them`);
        return err.result?.modifiedCount ?? err.result?.nModified ?? 0;
      }
    };
    result.results = await settle(ExamResult, "results");
    result.marks = await settle(ExamMarks, "marks");
    result.merged = await mergeLeftoverMarks({ studentIds: movableStudents, movable, sourceClass, targetClass, placed });
  }
  if (movableStudents.length > 0) {
    await ExamReportCardMeta.updateMany(
      { student: { $in: movableStudents }, class: sourceClass._id },
      { $set: { class: targetClass._id } },
    );
  }

  result.moved = true;
  result.students = movableStudents.length;
  result.kept = alreadyIds.size;
  return result;
}

// One student (admin edit form): same behaviour as the bulk move.
async function moveStudentExamData({ student, sourceClass, targetClass }) {
  const out = await moveStudentsExamData({ students: [student], sourceClass, targetClass });
  return { ...out, rollNumber: out.rolls.get(String(student._id)) ?? null };
}

/**
 * Marks that could not simply move because the student already has a row for the same
 * subject in the new section (for example an empty draft row). The entered values are copied
 * onto the new section's row, and only into rows that are still empty; nothing already entered
 * there is ever overwritten, and the old row is left untouched.
 */
async function mergeLeftoverMarks({ studentIds, movable, sourceClass, targetClass, placed }) {
  const left = await ExamMarks.find({ student: { $in: studentIds }, class: sourceClass._id, exam: { $in: movable } }).lean();
  if (left.length === 0) return 0;
  const there = await ExamMarks.find({ student: { $in: studentIds }, class: targetClass._id, exam: { $in: movable } }).lean();
  const key = (d) => `${d.exam}|${d.subjectKey}|${d.student}`;
  const mine = new Map(there.map((d) => [key(d), d]));
  const ops = [];
  for (const d of left) {
    const t = mine.get(key(d));
    if (!t || !isEntered(d) || isEntered(t)) continue;
    ops.push({
      updateOne: {
        filter: { _id: t._id },
        update: {
          $set: {
            attendance: d.attendance,
            marks: d.marks ?? null,
            writtenMarks: d.writtenMarks ?? null,
            internalMarks: d.internalMarks ?? null,
            oralMarks: d.oralMarks ?? null,
            grade: d.grade ?? null,
            remarks: d.remarks || "",
            status: d.status,
            ...(placed.get(String(d.student)) !== undefined ? { rollNumber: placed.get(String(d.student)) } : {}),
          },
        },
      },
    });
  }
  if (ops.length === 0) return 0;
  const out = await ExamMarks.bulkWrite(ops, { ordered: false });
  return out.modifiedCount || 0;
}

/**
 * Repairs students who were shifted to another section of the same class before exam
 * records followed them: finds their exam records still sitting in an old section and
 * moves them. Cheap when nothing is stale (one indexed query).
 */
async function healClassExamData(classId, session) {
  try {
    const students = await Student.find({ class: classId, session, status: "Active" }).select("_id").lean();
    if (students.length === 0) return 0;
    const stale = await ExamRollNumber.find({
      student: { $in: students.map((s) => s._id) },
      class: { $ne: classId },
      session,
    })
      .select("student class")
      .lean();
    if (stale.length === 0) return 0;
    const target = await Class.findById(classId).lean();
    if (!target) return 0;
    const sources = new Map(
      (await Class.find({ _id: { $in: [...new Set(stale.map((r) => String(r.class)))] } }).lean()).map((c) => [String(c._id), c]),
    );
    let fixed = 0;
    const bySource = new Map();
    for (const r of stale) {
      const key = String(r.class);
      if (!bySource.has(key)) bySource.set(key, []);
      bySource.get(key).push({ _id: r.student });
    }
    for (const [key, list] of bySource) {
      const source = sources.get(key);
      if (!source || !sameClass(source.name, target.name)) continue;
      const out = await moveStudentsExamData({ students: list, sourceClass: source, targetClass: target });
      if (out.moved) fixed += out.students;
    }
    return fixed;
  } catch (err) {
    logger.error(`[Shift] Exam data repair failed for class ${classId}: ${err.message}`);
    return 0;
  }
}

/**
 * Admin repair: every active student whose exam records still sit in a different section of
 * the same class (shifted earlier, or shifted when the move failed) gets them moved now.
 * Returns what was found and what was done, so nothing is silent.
 */
async function repairAllExamData() {
  const students = await Student.find({ status: "Active", isActive: true }).select("class session").lean();
  const byStudent = new Map(students.map((s) => [String(s._id), s]));
  const stale = await ExamRollNumber.find({ student: { $in: students.map((s) => s._id) } })
    .select("student class session")
    .lean();

  const groups = new Map(); // `${source}>${target}` -> { source, target, students: [] }
  for (const r of stale) {
    const st = byStudent.get(String(r.student));
    if (!st || String(r.class) === String(st.class)) continue;
    const key = `${r.class}>${st.class}`;
    if (!groups.has(key)) groups.set(key, { source: String(r.class), target: String(st.class), students: [] });
    groups.get(key).students.push({ _id: r.student });
  }

  const report = { checked: stale.length, found: 0, students: 0, marks: 0, results: 0, skippedExams: 0, skipped: [], errors: 0 };
  if (groups.size === 0) return report;
  const classIds = [...new Set([...groups.values()].flatMap((g) => [g.source, g.target]))];
  const classes = new Map((await Class.find({ _id: { $in: classIds } }).lean()).map((c) => [String(c._id), c]));

  for (const g of groups.values()) {
    const sourceClass = classes.get(g.source);
    const targetClass = classes.get(g.target);
    if (!sourceClass || !targetClass) continue;
    report.found += g.students.length;
    if (!sameClass(sourceClass.name, targetClass.name)) {
      report.skipped.push(`${sourceClass.name}-${sourceClass.section} to ${targetClass.name}-${targetClass.section} (different class: records stay where they are)`);
      continue;
    }
    try {
      const out = await moveStudentsExamData({ students: g.students, sourceClass, targetClass });
      report.students += out.students;
      report.marks += out.marks;
      report.results += out.results;
      report.skippedExams += out.skippedExams;
    } catch (err) {
      report.errors += 1;
      logger.error(`[Shift] Repair failed for ${sourceClass.name}-${sourceClass.section} to ${targetClass.name}-${targetClass.section}: ${err.message}`);
    }
  }
  return report;
}

module.exports = { moveStudentExamData, moveStudentsExamData, healClassExamData, repairAllExamData };
