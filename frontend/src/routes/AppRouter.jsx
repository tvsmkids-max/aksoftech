import { Suspense } from "react";
import { lazyWithRetry as lazy } from "../utils/lazyWithRetry";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { OWNER_LOGIN_REDIRECT } from "../utils/ownerOrg";
import ProtectedRoute from "./ProtectedRoute";
import RoleRoute from "./RoleRoute";
import { Box, LinearProgress } from "@mui/material";
import useAuth from "../hooks/useAuth";

// ─── Auth ───
const LoginPage = lazy(() => import("../pages/auth/LoginPage"));
const NotFoundPage = lazy(() => import("../pages/errors/NotFoundPage"));
const UnauthorizedPage = lazy(() => import("../pages/errors/UnauthorizedPage"));

// ─── Layout ───
const DashboardLayout = lazy(() => import("../layouts/DashboardLayout"));

// ─── Dashboards ───
const AdminDashboard = lazy(() => import("../pages/dashboard/AdminDashboard"));
const TeacherDashboard = lazy(
  () => import("../pages/dashboard/TeacherDashboard"),
);

// ─── Management ───
const ClassListPage = lazy(() => import("../pages/classes/ClassListPage"));
const StudentReportPage = lazy(
  () => import("../pages/students/StudentReportPage"),
);
const StudentListPage = lazy(() => import("../pages/students/StudentListPage"));
const StudentDetailPage = lazy(
  () => import("../pages/students/StudentDetailPage"),
);

// ─── Section Shift ───
const ShiftPage = lazy(() => import("../pages/shift/ShiftPage"));

// ─── Sessions & Settings ───
const SessionManagePage = lazy(
  () => import("../pages/sessions/SessionManagePage"),
);
const SettingsPage = lazy(() => import("../pages/settings/SettingsPage"));
const ApiAccessPage = lazy(() => import("../pages/integrations/ApiAccessPage"));
const ManagementLinksPage = lazy(() => import("../pages/integrations/ManagementLinksPage"));

// ─── Attendance ───
const MarkAttendancePage = lazy(
  () => import("../pages/attendance/MarkAttendancePage"),
);

// ─── Notices ───
const NoticesPage = lazy(() => import("../pages/notices/NoticesPage"));

// ─── Holidays ───
const HolidayManagePage = lazy(
  () => import("../pages/holidays/HolidayManagePage"),
);

// ─── Reports ───
const DailyReportPage = lazy(() => import("../pages/reports/DailyReportPage"));
const MonthlyReportPage = lazy(
  () => import("../pages/reports/MonthlyReportPage"),
);
const DefaultersReportPage = lazy(
  () => import("../pages/reports/DefaultersReportPage"),
);
const RegisterReportPage = lazy(
  () => import("../pages/reports/RegisterReportPage"),
);
const UnmarkedAttendancePage = lazy(
  () => import("../pages/reports/UnmarkedAttendancePage"),
);

// ─── Examinations (Admin) ───
const ExamListPage = lazy(() => import("../pages/exams/ExamListPage"));
const ExamDetailPage = lazy(() => import("../pages/exams/ExamDetailPage"));
const ExamMyClassPage = lazy(() => import("../pages/exams/ExamMyClassPage"));
const ExamMarksEntryPage = lazy(
  () => import("../pages/exams/ExamMarksEntryPage"),
);
const ExamMyResultsPage = lazy(
  () => import("../pages/exams/ExamMyResultsPage"),
);
const ExamSectionPage = lazy(() => import("../pages/exams/ExamSectionPage"));
const PricingPage = lazy(() => import("../pages/public/PricingPage"));
const OwnerDemoRequestsPage = lazy(() => import("../pages/owner/OwnerDemoRequestsPage"));
const OwnerShell = lazy(() => import("../pages/owner/OwnerShell"));
const OwnerSchoolsPage = lazy(() => import("../pages/owner/OwnerSchoolsPage"));
const OwnerPlatformPage = lazy(
  () => import("../pages/owner/OwnerPlatformPage"),
);
const OwnerSchoolPage = lazy(() => import("../pages/owner/OwnerSchoolPage"));
const OwnerSystemBackupPage = lazy(() => import("../pages/owner/OwnerSystemBackupPage"));
const OwnerActivityPage = lazy(() => import("../pages/owner/OwnerActivityPage"));
const OwnerAnnouncementsPage = lazy(() => import("../pages/owner/OwnerAnnouncementsPage"));
const OwnerAccountPage = lazy(() => import("../pages/owner/OwnerAccountPage"));
const OwnerAccountsPage = lazy(
  () => import("../pages/owner/OwnerAccountsPage"),
);
const ExamResultsHubPage = lazy(
  () => import("../pages/exams/ExamResultsHubPage"),
);
const ExamMyReportCardsPage = lazy(
  () => import("../pages/exams/ExamMyReportCardsPage"),
);

// ─── Analytics ───
const AnalyticsDashboard = lazy(
  () => import("../pages/analytics/AnalyticsDashboard"),
);

// ─── Management Dashboard (Public) ───
const ManagementDashboard = lazy(
  () => import("../pages/management/ManagementDashboard"),
);

// ─── Activity Logs ───
const ActivityLogPage = lazy(() => import("../pages/activity/ActivityLogPage"));
const UserManagementPage = lazy(
  () => import("../pages/users/UserManagementPage"),
);

// ─── Promotion ───
const PromotionPage = lazy(() => import("../pages/promotion/PromotionPage"));

// ─── Backup ───
const BackupPage = lazy(() => import("../pages/backup/BackupPage"));

const PageLoader = () => (
  <Box sx={{ position: "fixed", top: 0, left: 0, right: 0, zIndex: 9999 }}>
    <LinearProgress
      sx={{
        height: 3,
        "& .MuiLinearProgress-bar": {
          background:
            "linear-gradient(90deg, #4B3880 0%, #9B85DE 50%, #4B3880 100%)",
        },
      }}
    />
  </Box>
);

const HomeRedirect = () => {
  const { user, isLoading } = useAuth();
  if (isLoading) return null;
  if (user?.role === "admin") return <Navigate to="/dashboard" replace />;
  if (user?.role === "class")
    return <Navigate to="/teacher/dashboard" replace />;
  return <Navigate to="/login" replace />;
};

const routerFutureFlags = {
  v7_startTransition: true,
  v7_relativeSplatPath: true,
};

const AppRouter = () => (
  <BrowserRouter future={routerFutureFlags}>
    <Suspense fallback={<PageLoader />}>
      <Routes>
        {/* ═══ PUBLIC ROUTES ═══ */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/pricing" element={<PricingPage />} />
        <Route path="/unauthorized" element={<UnauthorizedPage />} />

        {/* ═══ PLATFORM OWNER (separate login, not a school user) ═══ */}
        {/* Owners now sign in on /login (code AKSOFTECH); old bookmarks keep working. */}
        <Route
          path="/owner/login"
          element={<Navigate to={OWNER_LOGIN_REDIRECT} replace />}
        />
        <Route path="/owner" element={<OwnerShell />}>
          <Route index element={<Navigate to="schools" replace />} />
          <Route path="schools" element={<OwnerSchoolsPage />} />
          <Route path="schools/:id" element={<OwnerSchoolPage />} />
          <Route path="backup" element={<OwnerSystemBackupPage />} />
          <Route path="activity" element={<OwnerActivityPage />} />
          <Route path="announcements" element={<OwnerAnnouncementsPage />} />
          <Route path="platform" element={<OwnerPlatformPage />} />
          <Route path="owners" element={<OwnerAccountsPage />} />
          <Route path="demo-requests" element={<OwnerDemoRequestsPage />} />
          <Route path="account" element={<OwnerAccountPage />} />
        </Route>
        <Route
          path="/management/attendance/:secretKey"
          element={<ManagementDashboard />}
        />

        {/* ═══ PROTECTED ROUTES ═══ */}
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <DashboardLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<HomeRedirect />} />

          {/* ─── Dashboards ─── */}
          <Route
            path="dashboard"
            element={
              <RoleRoute roles={["admin"]}>
                <AdminDashboard />
              </RoleRoute>
            }
          />

          <Route
            path="teacher/dashboard"
            element={
              <RoleRoute roles={["class"]}>
                <TeacherDashboard />
              </RoleRoute>
            }
          />

          <Route
            path="class/dashboard"
            element={<Navigate to="/teacher/dashboard" replace />}
          />

          {/* ─── Students ─── */}
          <Route path="students" element={<StudentListPage />} />
          <Route path="students/:id" element={<StudentDetailPage />} />
          <Route
            path="student-report"
            element={
              <RoleRoute roles={["admin"]}>
                <StudentReportPage />
              </RoleRoute>
            }
          />

          {/* ─── Section Shift (Admin only) ─── */}
          <Route
            path="students/shift"
            element={
              <RoleRoute roles={["admin"]}>
                <ShiftPage />
              </RoleRoute>
            }
          />

          {/* ─── Classes (Admin only) ─── */}
          <Route
            path="classes"
            element={
              <RoleRoute roles={["admin"]}>
                <ClassListPage />
              </RoleRoute>
            }
          />

          {/* ─── Sessions (Admin only) ─── */}
          <Route
            path="sessions"
            element={
              <RoleRoute roles={["admin"]}>
                <SessionManagePage />
              </RoleRoute>
            }
          />

          {/* ─── Settings (Admin only) ─── */}
          <Route
            path="settings"
            element={
              <RoleRoute roles={["admin"]}>
                <SettingsPage />
              </RoleRoute>
            }
          />

          {/* ─── System: API access and management links (Admin only) ─── */}
          <Route
            path="integrations/api-access"
            element={
              <RoleRoute roles={["admin"]}>
                <ApiAccessPage />
              </RoleRoute>
            }
          />
          <Route
            path="integrations/management-links"
            element={
              <RoleRoute roles={["admin"]}>
                <ManagementLinksPage />
              </RoleRoute>
            }
          />

          {/* ─── Attendance ─── */}
          <Route path="attendance/mark" element={<MarkAttendancePage />} />

          <Route
            path="notices"
            element={
              <RoleRoute roles={["admin"]}>
                <NoticesPage />
              </RoleRoute>
            }
          />

          {/* ─── Holidays ─── */}
          <Route path="holidays" element={<HolidayManagePage />} />

          {/* ─── Reports ─── */}
          <Route
            path="reports"
            element={<Navigate to="/reports/daily" replace />}
          />
          <Route path="reports/daily" element={<DailyReportPage />} />
          <Route path="reports/monthly" element={<MonthlyReportPage />} />
          <Route path="reports/defaulters" element={<DefaultersReportPage />} />
          <Route path="reports/register" element={<RegisterReportPage />} />
          <Route
            path="reports/unmarked"
            element={
              <RoleRoute roles={["admin"]}>
                <UnmarkedAttendancePage />
              </RoleRoute>
            }
          />

          {/* ─── Examinations (Admin only) ─── */}
          <Route
            path="exams"
            element={
              <RoleRoute roles={["admin"]}>
                <ExamListPage />
              </RoleRoute>
            }
          />
          <Route
            path="exams/mine"
            element={
              <RoleRoute roles={["class"]}>
                <ExamMyClassPage />
              </RoleRoute>
            }
          />
          <Route
            path="exams/mine/:id/marks"
            element={
              <RoleRoute roles={["class"]}>
                <ExamMarksEntryPage />
              </RoleRoute>
            }
          />
          <Route
            path="exams/section/:section"
            element={
              <RoleRoute roles={["admin"]}>
                <ExamSectionPage />
              </RoleRoute>
            }
          />
          <Route
            path="exams/results-reports"
            element={
              <RoleRoute roles={["admin"]}>
                <ExamResultsHubPage />
              </RoleRoute>
            }
          />
          {/* Old links */}
          <Route
            path="exams/report-cards"
            element={<Navigate to="/exams/results-reports?tab=cards" replace />}
          />
          <Route
            path="exams/reports"
            element={
              <Navigate to="/exams/results-reports?tab=reports" replace />
            }
          />
          <Route
            path="exams/section/results"
            element={<Navigate to="/exams/results-reports" replace />}
          />
          <Route
            path="exams/mine/report-cards"
            element={
              <RoleRoute roles={["class"]}>
                <ExamMyReportCardsPage />
              </RoleRoute>
            }
          />
          <Route
            path="exams/mine/:id/results"
            element={
              <RoleRoute roles={["class"]}>
                <ExamMyResultsPage />
              </RoleRoute>
            }
          />
          <Route
            path="exams/:id"
            element={
              <RoleRoute roles={["admin"]}>
                <ExamDetailPage />
              </RoleRoute>
            }
          />
          <Route
            path="exams/:id/:section"
            element={
              <RoleRoute roles={["admin"]}>
                <ExamDetailPage />
              </RoleRoute>
            }
          />

          {/* ─── Analytics ─── */}
          <Route path="analytics" element={<AnalyticsDashboard />} />

          {/* ─── Activity Logs (Admin only) ─── */}
          <Route
            path="activity-logs"
            element={
              <RoleRoute roles={["admin"]}>
                <ActivityLogPage />
              </RoleRoute>
            }
          />

          {/* ─── User Management (Admin only) ─── */}
          <Route
            path="users"
            element={
              <RoleRoute roles={["admin"]}>
                <UserManagementPage />
              </RoleRoute>
            }
          />

          {/* ─── Promotion (Admin only) ─── */}
          <Route
            path="promotion"
            element={
              <RoleRoute roles={["admin"]}>
                <PromotionPage />
              </RoleRoute>
            }
          />

          {/* ─── Backup & Restore (Admin only) ─── */}
          <Route
            path="backup"
            element={
              <RoleRoute roles={["admin"]}>
                <BackupPage />
              </RoleRoute>
            }
          />
        </Route>

        {/* ═══ 404 ═══ */}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  </BrowserRouter>
);

export default AppRouter;
