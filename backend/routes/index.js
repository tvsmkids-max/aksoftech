"use strict";

const express = require("express");
const router = express.Router();

const authRoutes = require("./auth.routes");
const sessionRoutes = require("./session.routes");
const settingsRoutes = require("./settings.routes");
const classRoutes = require("./class.routes");
const teacherRoutes = require("./teacher.routes");
const studentRoutes = require("./student.routes");
const attendanceRoutes = require("./attendance.routes");
const holidayRoutes = require("./holiday.routes");
const noticeRoutes = require("./notice.routes");
const reportRoutes = require("./report.routes");
const importRoutes = require("./import.routes");
const analyticsRoutes = require("./analytics.routes");
const activityLogRoutes = require("./activityLog.routes");
const promotionRoutes = require("./promotion.routes");
const backupRoutes = require("./backup.routes");
const shiftRoutes = require("./shift.routes");
const managementRoutes = require("./management.routes");
const externalApiRoutes = require("./externalApi.routes");
const accessLogRoutes = require("./accessLog.routes");
const userRoutes = require("./user.routes");
const examRoutes = require("./exam.routes");
const ownerRoutes = require("./owner.routes");
const announcementRoutes = require("./announcement.routes");
const platformRoutes = require("./platform.routes");
const schoolRoutes = require("./school.routes");
const publicRoutes = require("./public.routes");

router.use("/auth", authRoutes);
router.use("/sessions", sessionRoutes);
router.use("/settings", settingsRoutes);
router.use("/school", schoolRoutes);
router.use("/classes", classRoutes);
router.use("/teachers", teacherRoutes);
router.use("/students", studentRoutes);
router.use("/attendance", attendanceRoutes);
router.use("/holidays", holidayRoutes);
router.use("/notices", noticeRoutes);
router.use("/reports", reportRoutes);
router.use("/import", importRoutes);
router.use("/analytics", analyticsRoutes);
router.use("/activity-logs", activityLogRoutes);
router.use("/promotion", promotionRoutes);
router.use("/backup", backupRoutes);
router.use("/shift", shiftRoutes);
router.use("/management", managementRoutes);
router.use("/external", externalApiRoutes);
router.use("/access-logs", accessLogRoutes);
router.use("/users", userRoutes);
router.use("/exams", examRoutes);
router.use("/owner", ownerRoutes);
router.use("/announcements", announcementRoutes);
router.use("/platform", platformRoutes);
router.use("/public", publicRoutes);

router.get("/health", (req, res) => {
  const { getConnectionStatus } = require("../config/db");
  const dbStatus = getConnectionStatus();
  res.status(200).json({
    success: true,
    message: "School Attendance API is running",
    version: "1.0.0",
    timestamp: new Date().toISOString(),
    database: { connected: dbStatus.isConnected },
    uptime: `${Math.floor(process.uptime())}s`,
  });
});

module.exports = router;
