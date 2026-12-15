import { useState } from "react";
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { AppBar, Box, Button, Container, IconButton, Stack, Toolbar, Tooltip, Typography, useMediaQuery, useTheme } from "@mui/material";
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

const TABS = [
  ["Schools", "/owner/schools"],
  ["Brand settings", "/owner/platform"],
  ["Owners", "/owner/owners"],
  ["Demo requests", "/owner/demo-requests"],
  ["Account", "/owner/account"],
];

export default function OwnerShell() {
  const navigate = useNavigate();
  const { brand } = usePlatformBrand();
  const { isDark, toggleTheme } = useThemeMode();
  const t = appleTokens(isDark);
  const isMobile = useMediaQuery(useTheme().breakpoints.down("md"));
  const { pathname } = useLocation();
  const [profileOpen, setProfileOpen] = useState(false);
  if (!ownerToken.get()) return <Navigate to={OWNER_SIGN_IN_PATH} replace />;
  const logout = () => {
    ownerToken.clear();
    navigate(OWNER_SIGN_IN_PATH, { replace: true });
  };
  const tabs = [
    { value: "/owner/schools", label: "Schools", icon: <StoreOutlinedIcon /> },
    { value: "/owner/platform", label: "Brand", icon: <PaletteOutlinedIcon /> },
    { value: "/owner/owners", label: "Owners", icon: <GroupsOutlinedIcon /> },
    { value: "/owner/demo-requests", label: "Demos", icon: <ContactPhoneOutlinedIcon /> },
    { value: "profile", label: "Profile", icon: <InitialsAvatar name="Owner" size={26} /> },
  ];
  const active = pathname.startsWith("/owner/account") ? "profile" : tabs.find((x) => x.value !== "profile" && pathname.startsWith(x.value))?.value;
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
          {!isMobile && (<Stack direction="row" spacing={0.5} sx={{ flexGrow: 1, flexWrap: "wrap" }}>
            {TABS.map(([label, to]) => (
              <Button
                key={to}
                component={NavLink}
                to={to}
                size="small"
                sx={{
                  color: t.mute,
                  fontWeight: 600,
                  "&.active": { color: t.brand, bgcolor: t.brandSoft },
                }}
              >
                {label}
              </Button>
            ))}
          </Stack>)}
          {isMobile && <Box sx={{ flexGrow: 1 }} />}
          <Tooltip title={isDark ? "Light mode" : "Dark mode"}>
            <IconButton onClick={toggleTheme} size="small" aria-label="Toggle theme" sx={{ color: t.mute }}>
              {isDark ? <LightModeOutlinedIcon sx={{ fontSize: 20 }} /> : <DarkModeOutlinedIcon sx={{ fontSize: 20 }} />}
            </IconButton>
          </Tooltip>
          {!isMobile && (
          <Button size="small" onClick={logout} sx={{ color: t.mute, fontWeight: 600 }}>
            Sign out
          </Button>)}
        </Toolbar>
      </AppBar>
      <Container maxWidth="md" sx={{ py: 3, flexGrow: 1, pb: { xs: 12, md: 3 } }}>
        <Outlet />
      </Container>
      <AppFooter />
      {isMobile && (
        <>
          <FloatingTabBar items={tabs} active={active} onChange={(v) => (v === "profile" ? setProfileOpen(true) : navigate(v))} />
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
        </>
      )}
    </Box>
  );
}
