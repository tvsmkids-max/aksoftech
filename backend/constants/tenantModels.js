"use strict";

// Models whose records belong to one school (they carry the tenantScope plugin).
module.exports = Object.freeze([
  "User", "Student", "Class", "Teacher", "Attendance", "Holiday", "AcademicSession", "Settings",
  "ActivityLog", "ManagementAccess", "ExternalApiKey",
  "exam/Exam", "exam/ExamAuditLog", "exam/ExamClassConfig", "exam/ExamMarks", "exam/ExamMarksSubmission",
  "exam/ExamRankApproval", "exam/ExamReportCardMeta", "exam/ExamResult", "exam/ExamRollNumber",
  "exam/ExamSubject", "exam/ExamTimetableEntry",
]);
