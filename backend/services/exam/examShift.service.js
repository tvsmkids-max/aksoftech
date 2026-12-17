"use strict";

const ExamRollNumber = require("../../models/exam/ExamRollNumber.model");
const ExamMarks = require("../../models/exam/ExamMarks.model");
const ExamResult = require("../../models/exam/ExamResult.model");
const ExamReportCardMeta = require("../../models/exam/ExamReportCardMeta.model");
const ExamMarksSubmission = require("../../models/exam/ExamMarksSubmission.model");
const ExamRankApproval = require("../../models/exam/ExamRankApproval.model");
const Attendance = require("../../models/Attendance.model");
const { isEntered } = require("./examMarksRules");
const Class = require("../../models/Class.model");
const Student = require("../../models/Student.model");
const logger = require("../../utils/logger");

/**
 * Everything a student has in their class moves with them when they are shifted to another
 * class or section (LKG-A -> LKG-B, LKG -> UKG, ...):
 *  - attendance of the current session,
 *  - exam roll number (the next free number in the new class; the old one stays in the
 *    history, existing numbers are never changed or reused),
 *  - entered marks, calculated / published results and report-card fields.
 * Nothing is deleted,. Running it twice cannot move anything twice (every update only
 * touches records still in the old class). A class in this system is one record per section,
 * so a section change is a class change for the data.
 */
async function moveStudentsExamData({ students, sourceClass, targetClass, by = null, resetMarks = false }) {
  const result = { moved: false, reset: false, marksDeleted: 0, resultsDeleted: 0, examsReopened: 0, students: 0, marks: 0, results: 0, attendance: 0, skippedExams: 0, rolls: new Map() };
  if (!students.length || String(sourceClass._id) === String(targetClass._id)) return result;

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
  const movable = examIds; // every exam of the student moves with them

  if (resetMarks && movableStudents.length > 0) {
    // Moved to a different class: the old class's marks and results do not belong to the new
    // class, so they are deleted (no backup, by the admin's choice) and the new class's marks
    // entry is opened again so the marks can be filled. Roll number and attendance still move.
    if (examIds.length > 0) {
      const gone = { student: { $in: movableStudents }, class: sourceClass._id, exam: { $in: examIds } };
      result.marksDeleted = (await ExamMarks.deleteMany(gone)).deletedCount || 0;
      result.resultsDeleted = (await ExamResult.deleteMany(gone)).deletedCount || 0;
      result.examsReopened = await reopenMarksEntry({ examIds, targetClass, from, to, by });
    }
    result.reset = true;
  }

  if (!resetMarks && movable.length > 0 && movableStudents.length > 0) {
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
    if (resetMarks) {
      await ExamReportCardMeta.deleteMany({ student: { $in: movableStudents }, class: sourceClass._id });
    } else {
      await ExamReportCardMeta.updateMany(
        { student: { $in: movableStudents }, class: sourceClass._id },
        { $set: { class: targetClass._id } },
      );
    }
  }

  // Attendance of the current session follows the student (one record per student per day,
  // so it can never clash).
  if (movableStudents.length > 0) {
    const sessions = await Student.distinct("session", { _id: { $in: movableStudents } });
    if (sessions.length > 0) {
      const a = await Attendance.updateMany(
        { student: { $in: movableStudents }, class: sourceClass._id, session: { $in: sessions } },
        { $set: { class: targetClass._id } },
      );
      result.attendance = a.modifiedCount || 0;
    }
  }

  // Ranks of both classes change when students move, so an earlier rank approval no longer
  // matches: it is withdrawn and the admin approves the ranks again (nothing else is touched).
  if (movableStudents.length > 0) {
    const sessions = await Student.distinct("session", { _id: { $in: movableStudents } });
    if (sessions.length > 0) {
      await ExamRankApproval.deleteMany({ class: { $in: [sourceClass._id, targetClass._id] }, session: { $in: sessions } });
    }
  }

  result.moved = true;
  result.students = movableStudents.length;
  result.kept = alreadyIds.size;
  return result;
}

// Opens marks entry again for the new class in these exams (draft = teachers can enter marks).
async function reopenMarksEntry({ examIds, targetClass, from, to, by }) {
  const subs = await ExamMarksSubmission.find({ exam: { $in: examIds }, class: targetClass._id, status: { $ne: "draft" } })
    .select("_id")
    .lean();
  if (subs.length === 0) return 0;
  await ExamMarksSubmission.updateMany(
    { _id: { $in: subs.map((x) => x._id) } },
    {
      $set: { status: "draft", submittedAt: null, lockedAt: null },
      $inc: { reopenCount: 1 },
      $push: { history: { action: "reopened", at: new Date(), by: by || undefined, byName: "System", reason: `Student shifted from ${from} to ${to}: marks to be filled again` } },
    },
  );
  return subs.length;
}

// One student (admin edit form): same behaviour as the bulk move.
async function moveStudentExamData({ student, sourceClass, targetClass, by = null, resetMarks = false }) {
  const out = await moveStudentsExamData({ students: [student], sourceClass, targetClass, by, resetMarks });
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
  await healClassAttendance(classId, session);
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
      if (!source) continue;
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
 * Attendance of students shifted before attendance moved with them: any attendance row of the
 * class's current students that still sits in another class (same session) is moved here.
 * One indexed update; does nothing when everything is already in place.
 */
async function healClassAttendance(classId, session) {
  try {
    const students = await Student.find({ class: classId, session }).select("_id").lean();
    if (students.length === 0) return 0;
    const out = await Attendance.updateMany(
      { student: { $in: students.map((x) => x._id) }, class: { $ne: classId }, session },
      { $set: { class: classId } },
    );
    return out.modifiedCount || 0;
  } catch (e) {
    logger.warn(`Attendance heal failed for class ${classId}: ${e.message}`);
    return 0;
  }
}

module.exports = { moveStudentExamData, moveStudentsExamData, healClassExamData, healClassAttendance };
