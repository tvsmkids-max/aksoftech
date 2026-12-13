import { Box, ButtonBase, Typography } from "@mui/material";
import { useNavigate } from "react-router-dom";
import EventNoteOutlinedIcon from "@mui/icons-material/EventNoteOutlined";
import TodayOutlinedIcon from "@mui/icons-material/TodayOutlined";
import GroupsOutlinedIcon from "@mui/icons-material/GroupsOutlined";
import ClassOutlinedIcon from "@mui/icons-material/ClassOutlined";
import CampaignOutlinedIcon from "@mui/icons-material/CampaignOutlined";
import ManageAccountsOutlinedIcon from "@mui/icons-material/ManageAccountsOutlined";
import useThemeMode from "../../../hooks/useThemeMode";
import { appleTokens, cardSx } from "../../../themes/appleTokens";

const ACTIONS = [
  { label: "Mark", path: "/attendance/mark", Icon: EventNoteOutlinedIcon, color: "#0A84FF" },
  { label: "Reports", path: "/reports/daily", Icon: TodayOutlinedIcon, color: "#AF52DE" },
  { label: "Students", path: "/students", Icon: GroupsOutlinedIcon, color: "#34C759" },
  { label: "Classes", path: "/classes", Icon: ClassOutlinedIcon, color: "#FF9F0A" },
  { label: "Notices", path: "/notices", Icon: CampaignOutlinedIcon, color: "#FF453A" },
  { label: "Users", path: "/users", Icon: ManageAccountsOutlinedIcon, color: "#5E5CE6" },
];

/** Shortcuts for the school admin, styled like the teacher dashboard's. */
export default function AdminQuickActions() {
  const navigate = useNavigate();
  const { isDark } = useThemeMode();
  const t = appleTokens(isDark);
  return (
    <Box sx={{ mt: 3 }}>
      <Typography component="h2" sx={{ fontWeight: 700, fontSize: "1.15rem", letterSpacing: "-0.01em", mb: 1.5, color: t.ink }}>
        Quick actions
      </Typography>
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "repeat(3, 1fr)", md: "repeat(6, 1fr)" }, gap: { xs: 1, sm: 1.75 } }}>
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
            <Box sx={{ width: { xs: 42, sm: 52 }, height: { xs: 42, sm: 52 }, borderRadius: "14px", bgcolor: color, color: "#fff", display: "grid", placeItems: "center" }}>
              <Icon sx={{ fontSize: { xs: 22, sm: 26 } }} />
            </Box>
            <Typography sx={{ fontWeight: 600, fontSize: { xs: "0.74rem", sm: "0.85rem" }, color: t.ink }}>{label}</Typography>
          </ButtonBase>
        ))}
      </Box>
    </Box>
  );
}
