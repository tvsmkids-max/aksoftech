"use strict";

const ExamRollNumber = require("../../models/exam/ExamRollNumber.model");
const ExamMarks = require("../../models/exam/ExamMarks.model");
const ExamResult = require("../../models/exam/ExamResult.model");
const ExamReportCardMeta = require("../../models/exam/ExamReportCardMeta.model");
const ExamClassConfig = require("../../models/exam/ExamClassConfig.model");
const { sameClass } = require("../../utils/classLevel");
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
  let pending = recs;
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
    const [m, r] = await Promise.all([ExamMarks.bulkWrite(ops), ExamResult.bulkWrite(ops)]);
    result.marks = m.modifiedCount || 0;
    result.results = r.modifiedCount || 0;
  }
  if (movableStudents.length > 0) {
    await ExamReportCardMeta.updateMany(
      { student: { $in: movableStudents }, class: sourceClass._id },
      { $set: { class: targetClass._id } },
    );
  }

  result.moved = true;
  result.students = movableStudents.length;
  return result;
}

// One student (admin edit form): same behaviour as the bulk move.
async function moveStudentExamData({ student, sourceClass, targetClass }) {
  const out = await moveStudentsExamData({ students: [student], sourceClass, targetClass });
  return { ...out, rollNumber: out.rolls.get(String(student._id)) ?? null };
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

module.exports = { moveStudentExamData, moveStudentsExamData, healClassExamData };
