"use strict";

const Student = require("../models/Student.model");
const Class = require("../models/Class.model");
const AcademicSession = require("../models/AcademicSession.model");
const { classLevel } = require("../utils/classLevel");
const { createAuditLog } = require("../middlewares/audit.middleware");
const logger = require("../utils/logger");
const { oid, oidList } = require("../utils/safeId");

const throwError = (message, statusCode = 400) => {
  throw Object.assign(new Error(message), { statusCode });
};

// A class belongs to one session: the chosen classes must match the chosen sessions.
const assertClassInSession = (cls, sessionId, label) => {
  if (cls.session && String(cls.session) !== String(sessionId)) {
    throwError(`The ${label} class does not belong to the ${label} session you selected`, 400);
  }
};

// Class 12 is the last class: its students pass out instead of moving up.
const FINAL_LEVEL = 15;
const assertFinalClass = (cls) => {
  if (classLevel(cls.name) !== FINAL_LEVEL) {
    throwError("Pass out is only available for the last class (Class 12)", 400);
  }
};

class PromotionService {
  /** Students of the final class who can pass out (still active). */
  async previewPassOut({ sourceClassId, sourceSessionId }) {
    sourceClassId = oid(sourceClassId, "source class");
    sourceSessionId = oid(sourceSessionId, "source session");
    const [sourceClass, sourceSession] = await Promise.all([
      Class.findById(sourceClassId).lean(),
      AcademicSession.findById(sourceSessionId).lean(),
    ]);
    if (!sourceClass) throwError("Source class not found", 404);
    if (!sourceSession) throwError("Source session not found", 404);
    assertClassInSession(sourceClass, sourceSessionId, "source");
    assertFinalClass(sourceClass);
    const students = await Student.find({ class: sourceClassId, session: sourceSessionId, status: "Active", isActive: true })
      .sort("rollNumber")
      .lean();
    if (students.length === 0) throwError("No eligible students found in source class", 400);
    return {
      passOut: true,
      source: { class: sourceClass, session: sourceSession, totalStudents: students.length },
      eligible: students.map((s) => ({
        _id: s._id, scholarNumber: s.scholarNumber, name: s.name, fatherName: s.fatherName,
        currentRoll: s.rollNumber, newRoll: "-", gender: s.gender,
      })),
      alreadyPromoted: [],
      summary: { total: students.length, canPromote: students.length, alreadyDone: 0 },
    };
  }

  /**
   * Pass out: the students leave school. Their status becomes "TC" (kept, with a remark), they
   * stop appearing among active students, and all their records stay as they are.
   */
  async executePassOut({ sourceClassId, sourceSessionId, studentIds, user, req }) {
    sourceClassId = oid(sourceClassId, "source class");
    sourceSessionId = oid(sourceSessionId, "source session");
    studentIds = oidList(studentIds, "student");
    const [sourceClass, sourceSession] = await Promise.all([
      Class.findById(sourceClassId).lean(),
      AcademicSession.findById(sourceSessionId).lean(),
    ]);
    if (!sourceClass) throwError("Source class not found", 404);
    if (!sourceSession) throwError("Source session not found", 404);
    assertClassInSession(sourceClass, sourceSessionId, "source");
    assertFinalClass(sourceClass);
    const out = await Student.updateMany(
      { _id: { $in: studentIds }, class: sourceClassId, session: sourceSessionId, status: "Active", isActive: true },
      { $set: { status: "TC", statusRemark: `Passed out of ${sourceClass.name} (${sourceSession.name})`, statusDate: new Date(), isActive: false } },
    );
    const n = out.modifiedCount || 0;
    if (n === 0) throwError("No valid students selected", 400);
    await createAuditLog({
      user,
      action: "PROMOTE",
      module: "Student",
      description: `Passed out ${n} students from ${sourceClass.name}-${sourceClass.section} (${sourceSession.name})`,
      req,
    });
    return { promoted: n, failed: 0, skipped: 0, total: studentIds.length, passedOut: true };
  }

  /**
   * Makes sure the target session has every class the source session has (same name, section
   * and teacher label). Existing classes are left alone, so it is safe to run any number of
   * times. Each new class gets its own login (the earlier session's PIN is kept).
   */
  async prepareSession({ sourceSessionId, targetSessionId, user, req }) {
    sourceSessionId = oid(sourceSessionId, "source session");
    targetSessionId = oid(targetSessionId, "target session");
    if (sourceSessionId === targetSessionId) throwError("Source and target session must be different", 400);
    const [src, tgt] = await Promise.all([
      AcademicSession.findById(sourceSessionId).lean(),
      AcademicSession.findById(targetSessionId).lean(),
    ]);
    if (!src) throwError("Source session not found", 404);
    if (!tgt) throwError("Target session not found", 404);

    const classService = require("./class.service");
    const [fromClasses, toClasses] = await Promise.all([
      Class.find({ session: sourceSessionId, isArchived: false }).sort({ displayOrder: 1, createdAt: 1 }).lean(),
      Class.find({ session: targetSessionId }).select("name section").lean(),
    ]);
    const have = new Set(toClasses.map((c) => `${c.name}|${c.section}`));
    let created = 0;
    for (const c of fromClasses) {
      if (have.has(`${c.name}|${c.section}`)) continue;
      try {
        await classService.create(
          { name: c.name, section: c.section, session: targetSessionId, teacherLabel: c.teacherLabel || "", displayOrder: c.displayOrder || 0, description: c.description || "" },
          user,
          req,
        );
        created++;
      } catch (e) {
        if (e.statusCode !== 409) throw e; // created meanwhile by someone else
      }
    }
    return { created, alreadyThere: fromClasses.length - created, total: fromClasses.length };
  }

  /**
   * Preview promotion — shows what will happen
   */
  async preview({
    sourceClassId,
    sourceSessionId,
    targetClassId,
    targetSessionId,
  }) {
    sourceClassId = oid(sourceClassId, "source class");
    sourceSessionId = oid(sourceSessionId, "source session");
    targetClassId = oid(targetClassId, "target class");
    targetSessionId = oid(targetSessionId, "target session");
    const sourceClass = await Class.findById(sourceClassId).lean();
    if (!sourceClass) throwError("Source class not found", 404);
    assertClassInSession(sourceClass, sourceSessionId, "source");

    const sourceSession =
      await AcademicSession.findById(sourceSessionId).lean();
    if (!sourceSession) throwError("Source session not found", 404);

    const targetClass = await Class.findById(targetClassId).lean();
    if (!targetClass) throwError("Target class not found", 404);
    assertClassInSession(targetClass, targetSessionId, "target");

    const targetSession =
      await AcademicSession.findById(targetSessionId).lean();
    if (!targetSession) throwError("Target session not found", 404);

    if (sourceSessionId === targetSessionId) {
      throwError("Source and target session must be different", 400);
    }

    const students = await Student.find({
      class: sourceClassId,
      session: sourceSessionId,
      status: "Active",
      isActive: true,
    })
      .sort("rollNumber")
      .lean();

    if (students.length === 0) {
      throwError("No eligible students found in source class", 400);
    }

    const scholarNumbers = students.map((s) => s.scholarNumber);
    const alreadyPromoted = await Student.find({
      scholarNumber: { $in: scholarNumbers },
      session: targetSessionId,
    })
      .select("scholarNumber")
      .lean();

    const promotedSet = new Set(alreadyPromoted.map((s) => s.scholarNumber));

    const existingInTarget = await Student.find({
      class: targetClassId,
      session: targetSessionId,
    })
      .select("rollNumber")
      .lean();

    const existingRolls = existingInTarget
      .map((s) => parseInt(s.rollNumber, 10))
      .filter((n) => !isNaN(n));
    const maxRoll = existingRolls.length > 0 ? Math.max(...existingRolls) : 0;

    let nextRoll = maxRoll;
    const eligible = [];
    const alreadyDone = [];

    students.forEach((s) => {
      if (promotedSet.has(s.scholarNumber)) {
        alreadyDone.push({
          _id: s._id,
          scholarNumber: s.scholarNumber,
          name: s.name,
          rollNumber: s.rollNumber,
          reason: "Already exists in target session",
        });
      } else {
        nextRoll++;
        eligible.push({
          _id: s._id,
          scholarNumber: s.scholarNumber,
          name: s.name,
          fatherName: s.fatherName,
          currentRoll: s.rollNumber,
          newRoll: String(nextRoll),
          gender: s.gender,
        });
      }
    });

    return {
      source: {
        class: sourceClass,
        session: sourceSession,
        totalStudents: students.length,
      },
      target: {
        class: targetClass,
        session: targetSession,
        existingStudents: existingInTarget.length,
      },
      eligible,
      alreadyPromoted: alreadyDone,
      summary: {
        total: students.length,
        canPromote: eligible.length,
        alreadyDone: alreadyDone.length,
      },
    };
  }

  /**
   * Execute promotion — creates new student records
   */
  async execute({
    sourceClassId,
    sourceSessionId,
    targetClassId,
    targetSessionId,
    studentIds,
    user,
    req,
  }) {
    sourceClassId = oid(sourceClassId, "source class");
    sourceSessionId = oid(sourceSessionId, "source session");
    targetClassId = oid(targetClassId, "target class");
    targetSessionId = oid(targetSessionId, "target session");
    studentIds = oidList(studentIds, "student");
    const targetClass = await Class.findById(targetClassId).lean();
    if (!targetClass) throwError("Target class not found", 404);
    assertClassInSession(targetClass, targetSessionId, "target");

    const targetSession =
      await AcademicSession.findById(targetSessionId).lean();
    if (!targetSession) throwError("Target session not found", 404);

    if (sourceSessionId === targetSessionId) {
      throwError("Source and target session must be different", 400);
    }

    const students = await Student.find({
      _id: { $in: studentIds },
      class: sourceClassId,
      session: sourceSessionId,
      status: "Active",
      isActive: true,
    }).lean();

    if (students.length === 0) {
      throwError("No valid students selected", 400);
    }

    const scholarNumbers = students.map((s) => s.scholarNumber);
    const alreadyPromoted = await Student.find({
      scholarNumber: { $in: scholarNumbers },
      session: targetSessionId,
    })
      .select("scholarNumber")
      .lean();

    const promotedSet = new Set(alreadyPromoted.map((s) => s.scholarNumber));

    const toPromote = students.filter((s) => !promotedSet.has(s.scholarNumber));

    if (toPromote.length === 0) {
      throwError("All selected students are already promoted", 400);
    }

    const existingInTarget = await Student.find({
      class: targetClassId,
      session: targetSessionId,
    })
      .select("rollNumber")
      .lean();

    const existingRolls = existingInTarget
      .map((s) => parseInt(s.rollNumber, 10))
      .filter((n) => !isNaN(n));
    let nextRoll = existingRolls.length > 0 ? Math.max(...existingRolls) : 0;

    const newStudents = toPromote.map((s) => {
      nextRoll++;
      return {
        scholarNumber: s.scholarNumber,
        rollNumber: String(nextRoll),
        name: s.name,
        fatherName: s.fatherName,
        motherName: s.motherName,
        mobile: s.mobile,
        alternateMobile: s.alternateMobile || "",
        dob: s.dob,
        gender: s.gender,
        address: s.address,
        photo: s.photo,
        class: targetClassId,
        section: targetClass.section,
        session: targetSessionId,
        admissionDate: s.admissionDate,
        status: "Active",
        bloodGroup: s.bloodGroup || "",
        category: s.category || "",
        religion: s.religion || "",
        // copied as stored (still encrypted)
        aadharNumber: s.aadharNumber || "",
        penNumber: s.penNumber || "",
        samagraId: s.samagraId || "",
        apaarId: s.apaarId || "",
        isActive: true,
        createdBy: user._id,
      };
    });

    let promoted = 0;
    let failed = 0;

    try {
      const result = await Student.insertMany(newStudents, { ordered: false });
      promoted = result.length;
    } catch (err) {
      promoted = err.insertedDocs ? err.insertedDocs.length : 0;
      failed = newStudents.length - promoted;
      logger.error(`[Promotion] Some inserts failed: ${err.message}`);
    }

    const sourceClass = await Class.findById(sourceClassId).lean();

    await createAuditLog({
      user,
      action: "PROMOTE",
      module: "Student",
      description: `Promoted ${promoted} students from ${sourceClass?.name}-${sourceClass?.section} to ${targetClass.name}-${targetClass.section}`,
      req,
    });

    return {
      promoted,
      failed,
      skipped: alreadyPromoted.length,
      total: students.length,
    };
  }
}

module.exports = new PromotionService();
