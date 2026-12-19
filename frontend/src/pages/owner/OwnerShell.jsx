import { useState } from "react";
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { AppBar, Box, Container, Divider, Drawer, IconButton, List, ListItemButton, ListItemIcon, ListItemText, Toolbar, Tooltip, Typography, Button, useMediaQuery, useTheme } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import MenuIcon from "@mui/icons-material/Menu";
import CampaignOutlinedIcon from "@mui/icons-material/CampaignOutlined";
import HistoryOutlinedIcon from "@mui/icons-material/HistoryOutlined";
import CloudSyncOutlinedIcon from "@mui/icons-material/CloudSyncOutlined";
import LightModeOutlinedIcon from "@mui/icons-material/LightModeOutlined";
import DarkModeOutlinedIcon from "@mui/icons-material/DarkModeOutlined";
import StoreOutlinedIcon from "@mui/icons-material/StoreOutlined";
import PaletteOutlinedIcon from "@mui/icons-material/PaletteOutlined";
import ContactPhoneOutlinedIcon from "@mui/icons-material/ContactPhoneOutlined";
import GroupsOutlinedIcon from "@mui/icons-material/GroupsOutlined";
import InitialsAvatar from "../../components/layout/InitialsAvatar";
import ManageAccountsOutlinedIcon from "@mui/icons-material/ManageAccountsOutlined";
import FloatingTabBar from "../../components/layout/FloatingTabBar";
import ProfileSheet from "../../components/layout/ProfileSheet";
import { ownerToken } from "../../api/ownerApi";
import usePlatformBrand from "../../hooks/usePlatformBrand";
import AppFooter from "../../components/layout/AppFooter";
import useThemeMode from "../../hooks/useThemeMode";
import { appleTokens } from "../../themes/appleTokens";
import { OWNER_SIGN_IN_PATH } from "../../utils/ownerOrg";

// Kept out of sight on the home screen: opened from the menu button.
const MENU = [
  ["Schools", "/owner/schools", <StoreOutlinedIcon key="s" />],
  ["Announcements", "/owner/announcements", <CampaignOutlinedIcon key="a" />],
  ["Activity", "/owner/activity", <HistoryOutlinedIcon key="h" />],
  ["System backup", "/owner/backup", <CloudSyncOutlinedIcon key="b" />],
  ["Demo requests", "/owner/demo-requests", <ContactPhoneOutlinedIcon key="d" />],
  ["Brand settings", "/owner/platform", <PaletteOutlinedIcon key="p" />],
  ["Owners", "/owner/owners", <GroupsOutlinedIcon key="o" />],
];

export default function OwnerShell() {
  const navigate = useNavigate();
  const { brand } = usePlatformBrand();
  const { isDark, toggleTheme } = useThemeMode();
  const t = appleTokens(isDark);
  const isMobile = useMediaQuery(useTheme().breakpoints.down("md"));
  const { pathname } = useLocation();
  const [profileOpen, setProfileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  if (!ownerToken.get()) return <Navigate to={OWNER_SIGN_IN_PATH} replace />;
  const logout = () => {
    ownerToken.clear();
    navigate(OWNER_SIGN_IN_PATH, { replace: true });
  };
  const tabs = [
    { value: "/owner/schools", label: "Schools", icon: <StoreOutlinedIcon /> },
    { value: "menu", label: "Menu", icon: <MenuIcon /> },
    { value: "profile", label: "Profile", icon: <InitialsAvatar name="Owner" size={26} /> },
  ];
  const onSchools = pathname === "/owner/schools" || pathname.startsWith("/owner/schools/");
  const active = pathname.startsWith("/owner/account") ? "profile" : onSchools ? "/owner/schools" : "menu";
  const go = (to) => { setMenuOpen(false); navigate(to); };
  return (
    <Box sx={{ minHeight: "100vh", display: "flex", flexDirection: "column", bgcolor: t.page }}>
      <AppBar
        position="sticky"
        color="inherit"
        elevation={0}
        sx={{
          bgcolor: t.bar,
          backdropFilter: "saturate(180%) blur(20px)",
          WebkitBackdropFilter: "saturate(180%) blur(20px)",
          borderBottom: `1px solid ${t.line}`,
          color: t.ink,
        }}
      >
        <Toolbar sx={{ gap: 2, flexWrap: "wrap", py: { xs: 1, sm: 0 } }}>
          <Box sx={{ width: 36, height: 36, borderRadius: "11px", bgcolor: "#FFFFFF", boxShadow: t.shadow, display: "grid", placeItems: "center", p: 0.5 }}>
            <Box component="img" src={brand.logo || "/ak-logo.png"} alt="" sx={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }} />
          </Box>
          <Typography fontWeight={700}>{brand.productName || "Platform"} · Owner</Typography>
          <Box sx={{ flexGrow: 1 }} />
          {!isMobile && (
            <Box component="nav" aria-label="Owner menu" sx={{ display: "flex", flexWrap: "wrap", gap: 0.25, mr: 1 }}>
              {MENU.map(([label, to]) => (
                <Button
                  key={to}
                  component={NavLink}
                  to={to}
                  end={to !== "/owner/schools"}
                  size="small"
                  sx={{ color: t.mute, fontWeight: 600, textTransform: "none", minWidth: 0, "&.active": { color: t.brand, bgcolor: t.brandSoft } }}
                >
                  {label}
                </Button>
              ))}
            </Box>
          )}
          <Tooltip title={isDark ? "Light mode" : "Dark mode"}>
            <IconButton onClick={toggleTheme} size="small" aria-label="Toggle theme" sx={{ color: t.mute }}>
              {isDark ? <LightModeOutlinedIcon sx={{ fontSize: 20 }} /> : <DarkModeOutlinedIcon sx={{ fontSize: 20 }} />}
            </IconButton>
          </Tooltip>
          <Tooltip title="Profile">
            <IconButton onClick={() => setProfileOpen(true)} size="small" aria-label="Profile" sx={{ p: 0.25 }}>
              <InitialsAvatar name="Owner" size={32} />
            </IconButton>
          </Tooltip>
        </Toolbar>
      </AppBar>
      <Container maxWidth="md" sx={{ py: 3, flexGrow: 1, pb: { xs: 12, md: 3 } }}>
        <Outlet />
      </Container>
      <AppFooter />
      {isMobile && <FloatingTabBar items={tabs} active={active} onChange={(v) => (v === "profile" ? setProfileOpen(true) : v === "menu" ? setMenuOpen(true) : navigate(v))} />}
      <Drawer anchor="right" open={menuOpen && isMobile} onClose={() => setMenuOpen(false)} PaperProps={{ sx: { width: 280, bgcolor: t.page } }}>
        <Box sx={{ display: "flex", alignItems: "center", px: 2.5, pt: 2, pb: 1 }}>
          <Typography fontWeight={800} sx={{ flexGrow: 1 }}>Owner menu</Typography>
          <IconButton onClick={() => setMenuOpen(false)} aria-label="Close menu" edge="end"><CloseIcon /></IconButton>
        </Box>
        <Divider />
        <List sx={{ px: 1, py: 1 }}>
          {MENU.map(([label, to, icon]) => (
            <ListItemButton key={to} selected={pathname === to || (to === "/owner/schools" && onSchools)} onClick={() => go(to)} sx={{ borderRadius: "12px", mb: 0.25 }}>
              <ListItemIcon sx={{ minWidth: 38 }}>{icon}</ListItemIcon>
              <ListItemText primary={label} primaryTypographyProps={{ fontWeight: 600 }} />
            </ListItemButton>
          ))}
        </List>
      </Drawer>
      <ProfileSheet
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        name="Platform owner"
        role="Owner"
        extra={
          <Button fullWidth variant="outlined" startIcon={<ManageAccountsOutlinedIcon />} onClick={() => { setProfileOpen(false); navigate("/owner/account"); }} sx={{ py: 1.1, borderRadius: "14px", textTransform: "none", fontWeight: 700 }}>
            Account settings
          </Button>
        }
        onSignOut={logout}
      />
    </Box>
  );
}
