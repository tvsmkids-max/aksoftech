import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  Paper,
  Avatar,
  Box,
  Drawer,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Typography,
  Collapse,
  Divider,
  Stack,
  IconButton,
  useTheme,
} from "@mui/material";
import ClassOutlinedIcon from "@mui/icons-material/ClassOutlined";
import PersonOutlineIcon from "@mui/icons-material/PersonOutline";
import useSettings from "../../hooks/useSettings";
import FloatingTabBar from "./FloatingTabBar";
import ProfileSheet from "./ProfileSheet";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import HomeOutlinedIcon from "@mui/icons-material/HomeOutlined";
import EventNoteOutlinedIcon from "@mui/icons-material/EventNoteOutlined";
import EditNoteOutlinedIcon from "@mui/icons-material/EditNoteOutlined";
import TodayOutlinedIcon from "@mui/icons-material/TodayOutlined";
import PeopleOutlinedIcon from "@mui/icons-material/PeopleOutlined";
import MenuOutlinedIcon from "@mui/icons-material/MenuOutlined";
import CloseOutlinedIcon from "@mui/icons-material/CloseOutlined";
import { examMenuPathFor } from "../../utils/routeAccess";
import LogoutOutlinedIcon from "@mui/icons-material/LogoutOutlined";
import useAuth from "../../hooks/useAuth";
import { appleTokens } from "../../themes/appleTokens";
import { adminNav, teacherNav } from "./navConfig";

const MobileBottomNav = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isAdmin, logout } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const { settings } = useSettings();
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";
  const brand = appleTokens(isDark).brand;

  const tabs = [
    { value: "home", label: "Home", icon: <HomeOutlinedIcon /> },
    isAdmin
      ? { value: "students", label: "Students", icon: <PeopleOutlinedIcon /> }
      : { value: "mark", label: "Mark", icon: <EventNoteOutlinedIcon /> },
    isAdmin
      ? { value: "classes", label: "Classes", icon: <ClassOutlinedIcon /> }
      : { value: "students", label: "Students", icon: <PeopleOutlinedIcon /> },
    { value: "more", label: "More", icon: <MenuOutlinedIcon /> },
    { value: "profile", label: "Profile", icon: <PersonOutlineIcon /> },
  ];

  const homeRoute = isAdmin ? "/dashboard" : "/teacher/dashboard";

  // ✅ Active tab matcher (Ensures the top brand-purple bar highlights correctly)
  const getCurrentValue = () => {
    const path = location.pathname;
    if (
      path === "/dashboard" ||
      path === "/teacher/dashboard" ||
      path === "/class/dashboard"
    ) {
      return "home";
    }
    if (path.startsWith("/attendance/mark")) return "mark";
    if (path.startsWith("/exams")) return "marks";
    if (path.startsWith("/reports/daily")) return "daily";
    if (path.startsWith("/students")) return "students";
    if (path.startsWith("/classes")) return "classes";
    return false;
  };

  const handleChange = (newValue) => {
    if (newValue === "more") {
      setOpenGroup(undefined);
      setDrawerOpen(true);
      return;
    }
    if (newValue === "profile") {
      setProfileOpen(true);
      return;
    }
    const routes = {
      home: homeRoute,
      mark: "/attendance/mark",
      marks: "/exams/mine",
      daily: "/reports/daily",
      students: "/students",
      classes: "/classes",
    };
    if (routes[newValue]) navigate(routes[newValue]);
  };

  const handleDrawerNav = (path) => {
    setDrawerOpen(false);
    navigate(path);
  };

  const handleLogout = async () => {
    setDrawerOpen(false);
    await logout();
    navigate("/login", { replace: true });
  };

  // The same menu as the desktop sidebar, shown as groups that open and close.
  const menu = (isAdmin ? adminNav : teacherNav).filter((e) => e.id !== "dashboard");

  const isActivePath = (path) =>
    (examMenuPathFor(location.pathname) ?? location.pathname) === path ||
    (path !== "/exams" && location.pathname.startsWith(`${path}/`));

  const groupHasActive = (g) => g.children.some((c) => isActivePath(c.path));
  const activeGroupId = menu.find((e) => e.children && groupHasActive(e))?.id || null;
  // One group open at a time. Opening the sheet starts with the group you are in.
  const [openGroup, setOpenGroup] = useState(undefined); // undefined = follow the current page
  const openId = openGroup === undefined ? activeGroupId : openGroup;
  const tk = appleTokens(isDark);

  const roleLabel =
    user?.role === "admin"
      ? "Admin"
      : user?.role === "class"
        ? "Class"
        : user?.role || "";

  return (
    <>
      <FloatingTabBar items={tabs} active={getCurrentValue()} onChange={handleChange} />

      <ProfileSheet
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        name={user?.name}
        role={isAdmin ? "Admin" : "Class teacher"}
        rows={[
          { label: "School", value: settings?.schoolName && settings.schoolName !== "Setup Required" ? settings.schoolName : "" },
          { label: "Session", value: settings?.activeSession && typeof settings.activeSession === "object" ? settings.activeSession.name : "" },
        ]}
        onSignOut={handleLogout}
      />

      <Drawer
        anchor="bottom"
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        PaperProps={{
          sx: {
            borderRadius: "16px 16px 0 0",
            maxHeight: "80vh",
            bgcolor: "background.paper",
            backgroundImage: "none",
          },
        }}
      >
        <Box sx={{ textAlign: "center", pt: 1.5, pb: 1 }}>
          <Box
            sx={{
              width: 36,
              height: 4,
              borderRadius: 2,
              bgcolor: "divider",
              mx: "auto",
            }}
          />
        </Box>

        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ px: 2.5, pb: 1.5 }}>
          <Typography fontWeight={800} sx={{ fontSize: "1.1rem" }}>Menu</Typography>
          <IconButton onClick={() => setDrawerOpen(false)} size="small" sx={{ bgcolor: "action.hover" }}>
            <CloseOutlinedIcon sx={{ fontSize: 18 }} />
          </IconButton>
        </Stack>

        <Divider />

        <List sx={{ px: 1.5, py: 1 }}>
          {menu.map((entry) => {
            const rowSx = (active) => ({
              borderRadius: "12px",
              mb: 0.4,
              minHeight: 46,
              color: active ? tk.brand : tk.ink,
              bgcolor: active ? tk.brandSoft : "transparent",
            });
            const iconSx = (active) => ({ minWidth: 38, color: active ? tk.brand : tk.mute, "& svg": { fontSize: 21 } });
            const textProps = (active) => ({ fontSize: "0.92rem", fontWeight: active ? 700 : 600, color: "inherit", letterSpacing: "-0.01em" });

            if (!entry.children) {
              const active = isActivePath(entry.path);
              return (
                <ListItemButton key={entry.id} onClick={() => handleDrawerNav(entry.path)} sx={rowSx(active)}>
                  <ListItemIcon sx={iconSx(active)}>{entry.icon}</ListItemIcon>
                  <ListItemText primary={entry.label} primaryTypographyProps={textProps(active)} />
                </ListItemButton>
              );
            }

            const within = groupHasActive(entry);
            const open = openId === entry.id;
            return (
              <Box key={entry.id}>
                <ListItemButton
                  onClick={() => setOpenGroup(open ? null : entry.id)}
                  aria-expanded={open}
                  sx={rowSx(within && !open)}
                >
                  <ListItemIcon sx={iconSx(within)}>{entry.icon}</ListItemIcon>
                  <ListItemText primary={entry.label} primaryTypographyProps={textProps(within)} />
                  <ExpandMoreIcon sx={{ fontSize: 20, color: tk.mute, transition: "transform .2s ease", transform: open ? "rotate(180deg)" : "none" }} />
                </ListItemButton>
                <Collapse in={open} timeout="auto" unmountOnExit>
                  <List disablePadding sx={{ ml: 3.2, mb: 0.6, borderLeft: `1px solid ${tk.line}` }}>
                    {entry.children.map((c) => {
                      const active = isActivePath(c.path);
                      return (
                        <ListItemButton
                          key={c.path}
                          onClick={() => handleDrawerNav(c.path)}
                          sx={{ ...rowSx(active), ml: 0.5, minHeight: 42, py: 0.5 }}
                        >
                          <ListItemText primary={c.label} primaryTypographyProps={{ ...textProps(active), fontSize: "0.88rem", fontWeight: active ? 700 : 500 }} />
                        </ListItemButton>
                      );
                    })}
                  </List>
                </Collapse>
              </Box>
            );
          })}
        </List>

        <Box sx={{ textAlign: "center", pb: 3 }}>
          <Typography
            variant="caption"
            sx={{ color: "text.disabled", fontSize: "0.62rem" }}
          >
            v{import.meta.env.VITE_APP_VERSION || "1.0.0"} · AKSoftech
          </Typography>
        </Box>
      </Drawer>
    </>
  );
};

export default MobileBottomNav;
