import { Avatar, Box, Button, Divider, Drawer, Stack, Switch, Typography } from "@mui/material";
import DarkModeOutlinedIcon from "@mui/icons-material/DarkModeOutlined";
import LogoutOutlinedIcon from "@mui/icons-material/LogoutOutlined";
import useThemeMode from "../../hooks/useThemeMode";
import { appleTokens } from "../../themes/appleTokens";

// Bottom sheet opened by the Profile tab. rows: [{ label, value }]; extra: node shown above Sign out.
const ProfileSheet = ({ open, onClose, name, role, rows = [], extra = null, onSignOut }) => {
  const { isDark, toggleTheme } = useThemeMode();
  const t = appleTokens(isDark);
  const initials = String(name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";

  return (
    <Drawer
      anchor="bottom"
      open={open}
      onClose={onClose}
      PaperProps={{ sx: { borderRadius: "22px 22px 0 0", bgcolor: "background.paper", backgroundImage: "none", pb: "calc(16px + env(safe-area-inset-bottom))" } }}
    >
      <Box sx={{ width: 36, height: 4, borderRadius: 2, bgcolor: "divider", mx: "auto", mt: 1.25, mb: 2 }} />
      <Stack alignItems="center" spacing={0.75} sx={{ px: 2.5, pb: 2 }}>
        <Avatar sx={{ width: 64, height: 64, fontSize: "1.4rem", fontWeight: 700, bgcolor: t.brand, color: "#fff" }}>{initials}</Avatar>
        <Typography fontWeight={800} sx={{ fontSize: "1.1rem", textAlign: "center" }}>{name || "Account"}</Typography>
        <Typography variant="caption" sx={{ color: t.brand, bgcolor: t.brandSoft, px: 1.25, py: 0.25, borderRadius: 99, fontWeight: 700 }}>
          {role}
        </Typography>
      </Stack>

      <Box sx={{ mx: 2, borderRadius: "16px", bgcolor: t.page, overflow: "hidden" }}>
        {rows.filter((r) => r.value).map((r) => (
          <Box key={r.label}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ px: 2, py: 1.25 }}>
              <Typography variant="body2" color="text.secondary">{r.label}</Typography>
              <Typography variant="body2" fontWeight={700} sx={{ textAlign: "right", ml: 2, minWidth: 0 }} noWrap>{r.value}</Typography>
            </Stack>
            <Divider />
          </Box>
        ))}
        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ px: 2, py: 0.5 }}>
          <Stack direction="row" spacing={1} alignItems="center">
            <DarkModeOutlinedIcon sx={{ fontSize: 20, color: t.mute }} />
            <Typography variant="body2" fontWeight={600}>Dark mode</Typography>
          </Stack>
          <Switch checked={isDark} onChange={toggleTheme} />
        </Stack>
      </Box>

      {extra && <Box sx={{ mx: 2, mt: 1.5 }}>{extra}</Box>}

      <Box sx={{ px: 2, mt: 1.5 }}>
        <Button
          fullWidth
          color="error"
          variant="outlined"
          startIcon={<LogoutOutlinedIcon />}
          onClick={onSignOut}
          sx={{ py: 1.1, borderRadius: "14px", textTransform: "none", fontWeight: 700 }}
        >
          Sign out
        </Button>
      </Box>
    </Drawer>
  );
};

export default ProfileSheet;
