import { useState, useCallback, useMemo } from "react";
import {
  Alert,
  Box,
  Button,
  Divider,
  Skeleton,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";

import useAuth from "../../hooks/useAuth";
import {
  useTeacherSummary,
  useTeacherDefaulters,
  useUpcomingHolidays,
  dashboardKeys,
} from "../../hooks/useDashboard";
import HolidayBanner from "../../components/common/HolidayBanner";
import TeacherQuickActions from "./components/TeacherQuickActions";
import TeacherNotices from "./components/TeacherNotices";
import TeacherExamProgress from "./components/TeacherExamProgress";
import useThemeMode from "../../hooks/useThemeMode";
import { appleTokens, cardSx, pillBtnSx } from "../../themes/appleTokens";

const greetingText = () => {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
};

const getClassAccountLabel = (user) => {
  const lc = user?.linkedClass;
  if (lc && typeof lc === "object" && lc.name) {
    const section = lc.section ? `-${lc.section}` : "";
    return `${lc.name}${section}`.toUpperCase();
  }
  if (user?.name) return String(user.name).toUpperCase();
  return "CLASS ACCOUNT";
};

const useTk = () => appleTokens(useThemeMode().isDark);

const SectionTitle = ({ children, action }) => {
  const t = useTk();
  return (
    <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center", mb: 1.5 }}>
      <Typography component="h2" sx={{ fontWeight: 700, fontSize: "1.15rem", letterSpacing: "-0.01em", color: t.ink }}>
        {children}
      </Typography>
      {action}
    </Stack>
  );
};

/** Today's attendance: the main thing on this page. One card per class. */
const AttendanceSection = ({ classes, onMark, classLabel, greeting, todayLabel }) => {
  const t = useTk();
  const rows = classes || [];
  const pending = rows.filter((c) => !c.isMarkedToday).length;
  return (
    <Box sx={{ mb: 3, display: "grid", gap: 1.5 }}>
      {rows.map((cls) => {
        const marked = cls.isMarkedToday;
        return (
          <Box
            key={cls._id}
            sx={{
              ...cardSx(t),
              p: { xs: 2.25, sm: 3.5 },
              display: "flex",
              flexDirection: { xs: "column", sm: "row" },
              gap: 2,
              alignItems: { xs: "stretch", sm: "center" },
              justifyContent: "space-between",
            }}
          >
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontSize: { xs: "0.85rem", sm: "0.95rem" }, color: t.mute }}>{todayLabel}</Typography>
              <Typography component="h1" sx={{ fontWeight: 700, fontSize: { xs: "1.7rem", sm: "2.1rem" }, letterSpacing: "-0.025em", lineHeight: 1.15, color: t.ink }}>
                {greeting}, {classLabel || `${cls.name}${cls.section ? ` - ${cls.section}` : ""}`}
              </Typography>
              <Box
                sx={{
                  display: "inline-flex",
                  mt: 1.5,
                  px: 1.75,
                  py: 0.6,
                  borderRadius: 999,
                  fontSize: "0.85rem",
                  fontWeight: 600,
                  bgcolor: marked ? t.okBg : t.warnBg,
                  color: marked ? t.ok : t.warn,
                }}
              >
                {marked
                  ? `Marked: ${cls.present} present, ${cls.absent} absent (${cls.percentage}%)`
                  : `Not marked yet · ${cls.studentCount} students`}
              </Box>
              {rows.length > 1 && (
                <Typography sx={{ fontSize: "0.78rem", color: t.mute, mt: 0.75 }}>
                  {pending === 0 ? "All classes marked" : `${pending} of ${rows.length} classes pending`}
                </Typography>
              )}
            </Box>
            <Button
              variant="contained"
              size="large"
              onClick={onMark}
              sx={{ ...pillBtnSx(t), minWidth: 190, height: 52, fontSize: "1rem", ...(marked && { bgcolor: t.brandSoft, color: t.brand, "&:hover": { bgcolor: t.brandSoft } }) }}
            >
              {marked ? "Edit attendance" : "Take attendance"}
            </Button>
          </Box>
        );
      })}
    </Box>
  );
};

const Stat = ({ label, value, dot }) => {
  const t = useTk();
  return (
    <Box sx={{ ...cardSx(t), px: { xs: 1.75, sm: 2.5 }, py: { xs: 1.5, sm: 2.25 } }}>
      <Typography sx={{ fontSize: "0.8rem", fontWeight: 500, color: t.mute, display: "flex", alignItems: "center", gap: 0.75 }}>
        {dot && <Box component="span" sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: dot }} />}
        {label}
      </Typography>
      <Typography sx={{ fontWeight: 700, fontSize: { xs: "1.6rem", sm: "1.9rem" }, letterSpacing: "-0.02em", lineHeight: 1.2, color: t.ink }}>{value}</Typography>
    </Box>
  );
};

const SummaryStrip = ({ summary, period, setPeriod }) => {
  const t = useTk();
  return (
    <Box sx={{ mb: 3 }}>
      <SectionTitle
        action={
          <ToggleButtonGroup
            value={period}
            exclusive
            size="small"
            onChange={(_, v) => v && setPeriod(v)}
            sx={{
              bgcolor: t.line,
              borderRadius: "10px",
              p: "2px",
              "& .MuiToggleButtonGroup-grouped": { border: 0, borderRadius: "8px !important", textTransform: "none", px: 1.75, py: 0.4, fontSize: "0.8rem", fontWeight: 600, color: t.mute },
              "& .Mui-selected": { bgcolor: `${t.card} !important`, color: `${t.ink} !important`, boxShadow: "0 1px 3px rgba(0,0,0,.18)" },
            }}
          >
            <ToggleButton value="today">Today</ToggleButton>
            <ToggleButton value="week">Week</ToggleButton>
            <ToggleButton value="month">Month</ToggleButton>
          </ToggleButtonGroup>
        }
      >
        Summary
      </SectionTitle>
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr 1fr", sm: "repeat(4, 1fr)" }, gap: { xs: 1.25, sm: 1.75 } }}>
        <Stat label="Students" value={summary?.totalStudents || 0} />
        <Stat label="Present" value={summary?.present || 0} dot="#34C759" />
        <Stat label="Absent" value={summary?.absent || 0} dot="#FF3B30" />
        <Stat label="Attendance rate" value={`${summary?.percentage || 0}%`} />
      </Box>
    </Box>
  );
};

const ListPanel = ({ title, loading, empty, children, action }) => {
  const t = useTk();
  return (
    <Box>
      <SectionTitle action={action}>{title}</SectionTitle>
      <Box sx={cardSx(t)}>
        {loading ? (
          <Box sx={{ p: 2 }}>
            <Skeleton height={28} />
            <Skeleton height={28} />
          </Box>
        ) : empty && !children ? (
          <Typography variant="body2" sx={{ p: 2.25, color: t.mute }}>
            {empty}
          </Typography>
        ) : (
          <Stack divider={<Divider sx={{ borderColor: t.line }} />}>{children}</Stack>
        )}
      </Box>
    </Box>
  );
};

const TeacherDashboard = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [period, setPeriod] = useState("today");

  const { data: summary, isLoading: loading } = useTeacherSummary(period);
  const { data: defaulters = [], isLoading: defaultersLoading } = useTeacherDefaulters(5, 75);
  const { data: holidays = [], isLoading: holidaysLoading } = useUpcomingHolidays(3, 60);

  const t = useTk();
  const classLabel = useMemo(() => getClassAccountLabel(user), [user]);
  const todayLabel = useMemo(
    () =>
      new Date().toLocaleDateString("en-IN", {
        weekday: "long",
        day: "numeric",
        month: "short",
        year: "numeric",
      }),
    [],
  );

  const handleRefresh = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
  }, [queryClient]);

  const hasLinkedClass = Boolean(user?.linkedClass?._id || user?.linkedClass);
  const hasClasses = (summary?.totalClasses || 0) > 0;
  const isNonWorking = summary?.isHoliday || summary?.isNonWorkingDay;
  const goMark = () => navigate("/attendance/mark");

  let attendanceArea;
  if (loading) {
    attendanceArea = <Skeleton variant="rounded" height={110} sx={{ mb: 3 }} />;
  } else if (!hasLinkedClass) {
    attendanceArea = (
      <Alert severity="warning" sx={{ mb: 3 }}>
        No class is linked to this account. Contact the administrator to link a class login.
      </Alert>
    );
  } else if (!hasClasses) {
    attendanceArea = (
      <Alert
        severity="info"
        sx={{ mb: 3 }}
        action={
          <Button color="inherit" size="small" onClick={handleRefresh}>
            Refresh
          </Button>
        }
      >
        Class data could not be loaded. The class may be archived or temporarily unavailable.
      </Alert>
    );
  } else if (isNonWorking) {
    attendanceArea = (
      <Box sx={{ mb: 3 }}>
        <HolidayBanner
          isHoliday={summary.isHoliday}
          holiday={summary.holiday}
          today={summary.today}
          nextWorkingDay={summary.nextWorkingDay}
        />
      </Box>
    );
  } else {
    attendanceArea = (
      <>
        <AttendanceSection classes={summary?.classBreakdown} onMark={goMark} classLabel={classLabel} greeting={greetingText()} todayLabel={todayLabel} />
        <SummaryStrip summary={summary} period={period} setPeriod={setPeriod} />
      </>
    );
  }

  const showDetails = !loading && hasLinkedClass && hasClasses && !isNonWorking;

  return (
    <Box sx={{ width: "100%", maxWidth: 1000, mx: "auto" }}>
      <TeacherNotices />

      {attendanceArea}

      <TeacherExamProgress />
      <TeacherQuickActions />

      {showDetails && (
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" }, gap: 2.5 }}>
          <ListPanel
            title="Low attendance"
            action={<Typography variant="caption" sx={{ color: t.mute }}>below 75%</Typography>}
            loading={defaultersLoading}
            empty="No students below 75%."
          >
            {defaulters.length > 0 &&
              defaulters.map((s) => (
                <Stack
                  key={s._id}
                  direction="row"
                  spacing={2}
                  onClick={() => navigate("/students")}
                  sx={{ px: 2.25, py: 1.5, cursor: "pointer", alignItems: "center", "&:hover": { bgcolor: "action.hover" } }}
                >
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>
                      {s.name}
                    </Typography>
                    <Typography variant="caption" noWrap sx={{ color: "text.secondary", display: "block" }}>
                      {s.className}-{s.section} · Scholar {s.scholarNumber || "—"}
                    </Typography>
                  </Box>
                  <Typography variant="body2" sx={{ fontWeight: 700, color: t.bad }}>
                    {s.percentage || 0}%
                  </Typography>
                </Stack>
              ))}
          </ListPanel>

          <ListPanel title="Upcoming holidays" loading={holidaysLoading} empty="No holidays in the next 60 days.">
            {holidays.length > 0 &&
              holidays.map((h) => (
                <Stack key={h._id || h.name} direction="row" spacing={2} sx={{ px: 2.25, py: 1.5, alignItems: "center" }}>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>
                      {h.name}
                    </Typography>
                    <Typography variant="caption" sx={{ color: "text.secondary" }}>
                      {h.date
                        ? new Date(h.date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })
                        : ""}
                      {h.dayName ? ` · ${h.dayName}` : ""}
                    </Typography>
                  </Box>
                  <Typography variant="caption" sx={{ color: "text.secondary", whiteSpace: "nowrap" }}>
                    {h.daysUntil === 0 ? "Today" : h.daysUntil === 1 ? "Tomorrow" : `In ${h.daysUntil} days`}
                  </Typography>
                </Stack>
              ))}
          </ListPanel>
        </Box>
      )}
    </Box>
  );
};

export default TeacherDashboard;
