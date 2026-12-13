// One menu definition shared by the desktop sidebar and the mobile menu, so they never drift apart.
import AssessmentOutlinedIcon from "@mui/icons-material/AssessmentOutlined";
import AdminPanelSettingsOutlinedIcon from "@mui/icons-material/AdminPanelSettingsOutlined";
import DashboardOutlinedIcon from "@mui/icons-material/DashboardOutlined";
import PeopleOutlinedIcon from "@mui/icons-material/PeopleOutlined";
import QuizOutlinedIcon from "@mui/icons-material/QuizOutlined";
import EventNoteOutlinedIcon from "@mui/icons-material/EventNoteOutlined";
import BeachAccessOutlinedIcon from "@mui/icons-material/BeachAccessOutlined";
import SchoolOutlinedIcon from "@mui/icons-material/SchoolOutlined";
import SettingsOutlinedIcon from "@mui/icons-material/SettingsOutlined";

// A nav entry is either a plain link ({ path }) or a group ({ children }) that
// keeps related pages under one heading.
export const adminNav = [
  { id: "dashboard", label: "Dashboard", icon: <DashboardOutlinedIcon />, path: "/dashboard" },
  {
    id: "students",
    label: "Students",
    icon: <PeopleOutlinedIcon />,
    children: [
      { label: "All Students", path: "/students" },
      { label: "Student 360", path: "/student-report" },
      { label: "Class / Section Shift", path: "/students/shift" },
      { label: "Promotions", path: "/promotion" },
    ],
  },
  {
    id: "attendance",
    label: "Attendance",
    icon: <EventNoteOutlinedIcon />,
    children: [
      { label: "Take Attendance", path: "/attendance/mark" },
      { label: "Holidays", path: "/holidays" },
    ],
  },
  {
    id: "reports",
    label: "Reports",
    icon: <AssessmentOutlinedIcon />,
    children: [
      { label: "Daily", path: "/reports/daily" },
      { label: "Monthly", path: "/reports/monthly" },
      { label: "Defaulters", path: "/reports/defaulters" },
      { label: "Register", path: "/reports/register" },
      { label: "Unmarked", path: "/reports/unmarked" },
      { label: "Analytics", path: "/analytics" },
    ],
  },
  {
    id: "exams",
    label: "Examinations",
    icon: <QuizOutlinedIcon />,
    children: [
      { label: "All Examinations", path: "/exams" },
      { label: "Classes & Subjects", path: "/exams/section/classes" },
      { label: "Exam Timetable", path: "/exams/section/timetable" },
      { label: "Admit Cards", path: "/exams/section/admit-cards" },
      { label: "Marks Monitoring", path: "/exams/section/marks" },
      { label: "Results & Reports", path: "/exams/results-reports" },
      { label: "Half-Yearly Analytics", path: "/exams/analytics" },
    ],
  },
  {
    id: "academics",
    label: "Academics",
    icon: <SchoolOutlinedIcon />,
    children: [
      { label: "Classes", path: "/classes" },
      { label: "Sessions", path: "/sessions" },
    ],
  },
  {
    id: "administration",
    label: "Administration",
    icon: <AdminPanelSettingsOutlinedIcon />,
    children: [
      { label: "User Management", path: "/users" },
      { label: "Notices", path: "/notices" },
      { label: "Activity Logs", path: "/activity-logs" },
    ],
  },
  {
    id: "system",
    label: "System",
    icon: <SettingsOutlinedIcon />,
    children: [
      { label: "Backup", path: "/backup" },
      { label: "Management Links", path: "/integrations/management-links" },
      { label: "API Access", path: "/integrations/api-access" },
      { label: "Settings", path: "/settings" },
    ],
  },
];

export const teacherNav = [
  { id: "dashboard", label: "Dashboard", icon: <DashboardOutlinedIcon />, path: "/teacher/dashboard" },
  { id: "attendance", label: "Take Attendance", icon: <EventNoteOutlinedIcon />, path: "/attendance/mark" },
  { id: "students", label: "Students", icon: <PeopleOutlinedIcon />, path: "/students" },
  {
    id: "exams",
    label: "Examinations",
    icon: <QuizOutlinedIcon />,
    children: [
      { label: "Enter Exam Marks", path: "/exams/mine" },
      { label: "Report Cards", path: "/exams/mine/report-cards" },
    ],
  },
  {
    id: "reports",
    label: "Reports",
    icon: <AssessmentOutlinedIcon />,
    children: [
      { label: "Daily", path: "/reports/daily" },
      { label: "Monthly", path: "/reports/monthly" },
      { label: "Register", path: "/reports/register" },
    ],
  },
  { id: "holidays", label: "Holidays", icon: <BeachAccessOutlinedIcon />, path: "/holidays" },
];
