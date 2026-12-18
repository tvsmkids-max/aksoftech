"use strict";

const Student = require("../models/Student.model");
const Class = require("../models/Class.model");
const { createAuditLog } = require("../middlewares/audit.middleware");
const logger = require("../utils/logger");
const { oid, oidList } = require("../utils/safeId");
const { checkShift } = require("../utils/classLevel");
const { moveStudentsExamData } = require("./exam/examShift.service");

// A shift stays inside one academic session (moving to another session is Promotion).
const assertSameSession = (a, b) => {
  if (a.session && b.session && String(a.session) !== String(b.session)) {
    const e = new Error("Students can only be shifted within the same academic session. Use Promotion for a new session.");
    e.statusCode = 400;
    throw e;
  }
};

const throwError = (message, statusCode = 400) => {
  throw Object.assign(new Error(message), { statusCode });
};

class ShiftService {
  /**
   * Preview shift — optional for bulk tools; safe for single-student too
   * No rollNumber. No same-grade restriction (class + section shift allowed).
   */
  async preview({ sourceClassId, targetClassId, studentIds, user }) {
    sourceClassId = oid(sourceClassId, "source class");
    targetClassId = oid(targetClassId, "target class");
    studentIds = oidList(studentIds, "student");
    if (!sourceClassId) throwError("Source class is required", 400);
    if (!targetClassId) throwError("Target class is required", 400);
    if (sourceClassId.toString() === targetClassId.toString()) {
      throwError("Source and target class cannot be the same", 400);
    }

    const sourceClass = await Class.findById(sourceClassId).lean();
    if (!sourceClass) throwError("Source class not found", 404);

    const targetClass = await Class.findById(targetClassId).lean();
    if (!targetClass) throwError("Target class not found", 404);

    if (targetClass.isArchived) {
      throwError("Cannot shift to an archived class", 400);
    }

    assertSameSession(sourceClass, targetClass);
    const rule = checkShift(sourceClass.name, targetClass.name);
    if (!rule.ok) throwError(rule.reason, 400);

    const studentFilter = {
      class: sourceClassId,
      status: "Active",
      isActive: true,
    };

    if (Array.isArray(studentIds) && studentIds.length > 0) {
      studentFilter._id = { $in: studentIds };
    }

    const students = await Student.find(studentFilter).sort("name").lean();

    if (students.length === 0) {
      throwError("No eligible students found in source class", 400);
    }

    const targetStudents = await Student.find({
      class: targetClassId,
      isActive: true,
    })
      .select("scholarNumber")
      .lean();

    const targetScholars = new Set(
      targetStudents.map((s) => (s.scholarNumber || "").toUpperCase()),
    );

    const shiftable = [];
    const conflicts = [];

    students.forEach((s) => {
      const sn = (s.scholarNumber || "").toUpperCase();
      if (sn && targetScholars.has(sn)) {
        conflicts.push({
          _id: s._id,
          scholarNumber: s.scholarNumber,
          name: s.name,
          reason: "Scholar number already exists in target class",
        });
      } else {
        shiftable.push({
          _id: s._id,
          scholarNumber: s.scholarNumber,
          name: s.name,
          fatherName: s.fatherName,
          gender: s.gender,
          from: `${sourceClass.name}-${sourceClass.section}`,
          to: `${targetClass.name}-${targetClass.section}`,
        });
      }
    });

    return {
      source: {
        _id: sourceClass._id,
        name: sourceClass.name,
        section: sourceClass.section,
        label: `${sourceClass.name}-${sourceClass.section}`,
        totalStudents: students.length,
      },
      target: {
        _id: targetClass._id,
        name: targetClass.name,
        section: targetClass.section,
        label: `${targetClass.name}-${targetClass.section}`,
        existingStudents: targetStudents.length,
        afterShift: targetStudents.length + shiftable.length,
      },
      shiftable,
      conflicts,
      summary: {
        totalStudents: students.length,
        canShift: shiftable.length,
        conflicts: conflicts.length,
      },
    };
  }

  /**
   * Execute shift (supports 1+ students). Used by new row-level UI.
   */
  async execute({ sourceClassId, targetClassId, studentIds, user, req }) {
    sourceClassId = oid(sourceClassId, "source class");
    targetClassId = oid(targetClassId, "target class");
    studentIds = oidList(studentIds, "student");
    if (!sourceClassId) throwError("Source class is required", 400);
    if (!targetClassId) throwError("Target class is required", 400);
    if (sourceClassId.toString() === targetClassId.toString()) {
      throwError("Source and target class cannot be the same", 400);
    }

    if (!Array.isArray(studentIds) || studentIds.length === 0) {
      throwError("Select at least one student to shift", 400);
    }

    const targetClass = await Class.findById(targetClassId).lean();
    if (!targetClass) throwError("Target class not found", 404);
    if (targetClass.isArchived) {
      throwError("Cannot shift to an archived class", 400);
    }

    const sourceClass = await Class.findById(sourceClassId).lean();
    if (!sourceClass) throwError("Source class not found", 404);

    assertSameSession(sourceClass, targetClass);
    const rule = checkShift(sourceClass.name, targetClass.name);
    if (!rule.ok) throwError(rule.reason, 400);

    const students = await Student.find({
      _id: { $in: studentIds },
      class: sourceClassId,
      status: "Active",
      isActive: true,
    })
      .sort("name")
      .lean();

    if (students.length === 0) {
      throwError(
        "No valid students found. They may have been moved or deleted.",
        400,
      );
    }

    const targetScholars = await Student.find({
      class: targetClassId,
      scholarNumber: {
        $in: students.map((s) => s.scholarNumber).filter(Boolean),
      },
    })
      .select("scholarNumber")
      .lean();

    const conflictScholars = new Set(
      targetScholars.map((s) => (s.scholarNumber || "").toUpperCase()),
    );

    const toShift = students.filter(
      (s) => !conflictScholars.has((s.scholarNumber || "").toUpperCase()),
    );

    if (toShift.length === 0) {
      throwError(
        "All selected students already exist in the target class (scholar number conflict).",
        400,
      );
    }

    let shifted = 0;
    let failed = 0;
    const shiftedDetails = [];

    // One database update for the whole group (a class-wide shift must stay fast),
    // then the exam records follow in a few batched queries.
    try {
      await Student.updateMany(
        { _id: { $in: toShift.map((s) => s._id) }, class: sourceClassId },
        {
          $set: { class: targetClassId, section: targetClass.section || "" },
          // Explicitly do not touch rollNumber
          $unset: { rollNumber: "" },
        },
      );
      shifted = toShift.length;
    } catch (err) {
      failed = toShift.length;
      logger.error(`[Shift] Failed to shift students: ${err.message}`);
    }

    let examError = false;
    let exam = { rolls: new Map(), marks: 0, results: 0, skippedExams: 0 };
    if (shifted > 0) {
      // Roll number, marks and results follow the students (same class, other section).
      // Never blocks the shift: if it fails the students are still moved and the exam
      // records are brought across automatically the next time the class's exam data is opened.
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          exam = await moveStudentsExamData({ students: toShift, sourceClass, targetClass, by: user?._id, resetMarks: rule.resetsMarks });
          examError = false;
          break;
        } catch (err) {
          examError = true;
          logger.error(`[Shift] Exam data move failed (try ${attempt}): ${err.stack || err.message}`);
        }
      }
      for (const student of toShift) {
        shiftedDetails.push({
          examRollNumber: exam.rolls?.get(String(student._id)) ?? null,
          scholarNumber: student.scholarNumber,
          name: student.name,
          from: `${sourceClass.name}-${sourceClass.section}`,
          to: `${targetClass.name}-${targetClass.section}`,
        });
      }
    }

    const sampleNames = shiftedDetails
      .slice(0, 5)
      .map((s) => `${s.name} (${s.scholarNumber})`)
      .join(", ");
    const moreText =
      shiftedDetails.length > 5 ? ` and ${shiftedDetails.length - 5} more` : "";

    // The shift is done; a failing audit entry must never turn it into an error.
    try {
      await createAuditLog({
      user,
      action: "UPDATE",
      module: "Student",
      description:
        `Shifted ${shifted} student(s) from ${sourceClass.name}-${sourceClass.section} ` +
        `to ${targetClass.name}-${targetClass.section}: ${sampleNames}${moreText}`,
      resourceType: "Student",
      before: {
        sourceClass: `${sourceClass.name}-${sourceClass.section}`,
      },
      after: {
        targetClass: `${targetClass.name}-${targetClass.section}`,
        shifted,
        failed,
        examMarksMoved: exam.marks,
        examResultsMoved: exam.results,
        attendanceMoved: exam.attendance || 0,
      },
      req,
    });
    } catch (err) {
      logger.error(`[Shift] Audit log failed: ${err.message}`);
    }

    return {
      shifted,
      failed,
      conflicts: students.length - toShift.length,
      total: students.length,
      sourceClass: `${sourceClass.name}-${sourceClass.section}`,
      targetClass: `${targetClass.name}-${targetClass.section}`,
      shiftedDetails,
      // What happened to the exam records (roll numbers, marks, results) of the moved students.
      examData: {
        failed: examError,
        moved: exam.moved === true,
        attendanceMoved: exam.attendance || 0,
        rollNumbersMoved: exam.rolls ? exam.rolls.size : 0,
        marksMoved: exam.marks || 0,
        resultsMoved: exam.results || 0,
        examsSkipped: exam.skippedExams || 0,
        marksReset: exam.reset === true,
        marksDeleted: exam.marksDeleted || 0,
        examsReopened: exam.examsReopened || 0,
      },
    };
  }
}

module.exports = new ShiftService();
