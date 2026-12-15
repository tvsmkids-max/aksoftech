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
async function moveStudentExamData({ student, sourceClass, targetClass }) {
  const result = { moved: false, rollNumber: null, marks: 0, results: 0, skippedExams: 0 };
  if (!sameClass(sourceClass.name, targetClass.name)) return result;

  const studentId = student._id;
  const from = `${sourceClass.name}-${sourceClass.section}`;
  const to = `${targetClass.name}-${targetClass.section}`;

  // 1. Roll number
  const rec = await ExamRollNumber.findOne({ student: studentId, class: sourceClass._id });
  let newRoll = null;
  if (rec) {
    for (let attempt = 0; attempt < 4 && newRoll === null; attempt++) {
      const top = await ExamRollNumber.findOne({ session: rec.session, class: targetClass._id })
        .sort({ rollNumber: -1 })
        .select("rollNumber")
        .lean();
      const candidate = (top?.rollNumber || 0) + 1;
      try {
        await ExamRollNumber.updateOne(
          { _id: rec._id },
          {
            $set: { class: targetClass._id, rollNumber: candidate, source: "late_joiner" },
            $push: {
              history: {
                rollNumber: rec.rollNumber,
                changedAt: new Date(),
                reason: `Shifted from ${from} to ${to}`,
              },
            },
          },
        );
        newRoll = candidate;
      } catch (err) {
        if (err.code !== 11000) throw err; // someone took that number: try the next one
      }
    }
    if (newRoll === null) {
      logger.error(`[Shift] Could not assign a roll number to ${studentId} in ${to}`);
      return result;
    }
  }

  // 2. Marks, results and report-card fields: only for exams the new section has.
  const examIds = [
    ...new Set([
      ...(await ExamMarks.distinct("exam", { student: studentId, class: sourceClass._id })),
      ...(await ExamResult.distinct("exam", { student: studentId, class: sourceClass._id })),
    ].map(String)),
  ];
  const configured = new Set(
    (await ExamClassConfig.find({ class: targetClass._id, exam: { $in: examIds } }).select("exam").lean()).map((c) =>
      String(c.exam),
    ),
  );
  const movable = examIds.filter((id) => configured.has(id));
  result.skippedExams = examIds.length - movable.length;

  if (movable.length > 0) {
    const set = { class: targetClass._id };
    if (newRoll !== null) set.rollNumber = newRoll;
    const [m, r] = await Promise.all([
      ExamMarks.updateMany({ student: studentId, class: sourceClass._id, exam: { $in: movable } }, { $set: set }),
      ExamResult.updateMany({ student: studentId, class: sourceClass._id, exam: { $in: movable } }, { $set: set }),
    ]);
    result.marks = m.modifiedCount || 0;
    result.results = r.modifiedCount || 0;
  }
  await ExamReportCardMeta.updateMany(
    { student: studentId, class: sourceClass._id },
    { $set: { class: targetClass._id } },
  );

  result.moved = true;
  result.rollNumber = newRoll;
  return result;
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
    for (const r of stale) {
      const source = sources.get(String(r.class));
      if (!source || !sameClass(source.name, target.name)) continue;
      const out = await moveStudentExamData({ student: { _id: r.student }, sourceClass: source, targetClass: target });
      if (out.moved) fixed++;
    }
    return fixed;
  } catch (err) {
    logger.error(`[Shift] Exam data repair failed for class ${classId}: ${err.message}`);
    return 0;
  }
}

module.exports = { moveStudentExamData, healClassExamData };
