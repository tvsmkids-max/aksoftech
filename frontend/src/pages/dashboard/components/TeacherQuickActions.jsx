import { Box, ButtonBase, Typography } from "@mui/material";
import { useNavigate } from "react-router-dom";
import TodayOutlinedIcon from "@mui/icons-material/TodayOutlined";
import CalendarMonthOutlinedIcon from "@mui/icons-material/CalendarMonthOutlined";
import EditNoteOutlinedIcon from "@mui/icons-material/EditNoteOutlined";
import GroupsOutlinedIcon from "@mui/icons-material/GroupsOutlined";
import useThemeMode from "../../../hooks/useThemeMode";
import { appleTokens, cardSx } from "../../../themes/appleTokens";

const ACTIONS = [
  { label: "Daily", path: "/reports/daily", Icon: TodayOutlinedIcon, color: "#0A84FF" },
  { label: "Monthly", path: "/reports/monthly", Icon: CalendarMonthOutlinedIcon, color: "#AF52DE" },
  { label: "Exam", path: "/exams/mine", Icon: EditNoteOutlinedIcon, color: "#FF9F0A" },
  { label: "Students", path: "/students", Icon: GroupsOutlinedIcon, color: "#34C759" },
];

/** Four shortcuts a class teacher uses every day. */
export default function TeacherQuickActions() {
  const navigate = useNavigate();
  const { isDark } = useThemeMode();
  const t = appleTokens(isDark);
  return (
    <Box sx={{ mb: 3 }}>
      <Typography component="h2" sx={{ fontWeight: 700, fontSize: "1.15rem", letterSpacing: "-0.01em", mb: 1.5, color: t.ink }}>
        Quick actions
      </Typography>
      <Box sx={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: { xs: 1, sm: 1.75 } }}>
        {ACTIONS.map(({ label, path, Icon, color }) => (
          <ButtonBase
            key={path}
            onClick={() => navigate(path)}
            sx={{
              ...cardSx(t),
              flexDirection: "column",
              gap: 1,
              py: { xs: 1.75, sm: 2.25 },
              px: 0.5,
              transition: "transform .15s ease",
              "&:active": { transform: "scale(0.97)" },
              "&.Mui-focusVisible": { outline: `2px solid ${t.brand}` },
            }}
          >
            <Box
              sx={{
                width: { xs: 42, sm: 52 },
                height: { xs: 42, sm: 52 },
                borderRadius: "14px",
                bgcolor: color,
                color: "#fff",
                display: "grid",
                placeItems: "center",
              }}
            >
              <Icon sx={{ fontSize: { xs: 22, sm: 26 } }} />
            </Box>
            <Typography sx={{ fontWeight: 600, fontSize: { xs: "0.74rem", sm: "0.85rem" }, color: t.ink }}>{label}</Typography>
          </ButtonBase>
        ))}
      </Box>
    </Box>
  );
}
