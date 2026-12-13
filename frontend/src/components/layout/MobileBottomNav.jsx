import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  BottomNavigation,
  BottomNavigationAction,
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
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";
  const brand = appleTokens(isDark).brand;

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
    return false;
  };

  const handleChange = (_event, newValue) => {
    if (newValue === "more") {
      setOpenGroup(undefined);
      setDrawerOpen(true);
      return;
    }
    const routes = {
      home: homeRoute,
      mark: "/attendance/mark",
      marks: "/exams/mine",
      daily: "/reports/daily",
      students: "/students",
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
      <Paper
        sx={{
          position: "fixed",
          bottom: 0,
          left: 0,
          right: 0,
          zIndex: 1100,
          display: { xs: "block", md: "none" },
          borderTop: "1px solid",
          borderColor: "divider",
          borderRadius: 0,
          bgcolor: "background.paper",
          paddingBottom: "env(safe-area-inset-bottom)",
        }}
        elevation={0}
      >
        <BottomNavigation
          value={getCurrentValue()}
          onChange={handleChange}
          showLabels
          sx={{
            height: 60,
            bgcolor: "background.paper",
            "& .MuiBottomNavigationAction-root": {
              minWidth: "auto",
              padding: "6px 4px",
              color: "text.secondary",
              "&.Mui-selected": {
                color: brand,
                position: "relative",
                "&::before": {
                  content: '""',
                  position: "absolute",
                  top: 0,
                  left: "20%",
                  right: "20%",
                  height: 3,
                  borderRadius: "0 0 4px 4px",
                  bgcolor: brand,
                },
              },
            },
            "& .MuiBottomNavigationAction-label": {
              fontSize: "0.65rem",
              fontWeight: 600,
              marginTop: "2px",
              "&.Mui-selected": { fontSize: "0.68rem", fontWeight: 700 },
            },
          }}
        >
          <BottomNavigationAction
            label="Home"
            value="home"
            icon={<HomeOutlinedIcon sx={{ fontSize: 22 }} />}
          />
          <BottomNavigationAction
            label="Attendance"
            value="mark"
            icon={<EventNoteOutlinedIcon sx={{ fontSize: 22 }} />}
          />
          {isAdmin ? (
            <BottomNavigationAction
              label="Daily"
              value="daily"
              icon={<TodayOutlinedIcon sx={{ fontSize: 22 }} />}
            />
          ) : (
            <BottomNavigationAction
              label="Exam Marks"
              value="marks"
              icon={
                <EditNoteOutlinedIcon sx={{ fontSize: 22 }} />
              }
            />
          )}
          {/* ✅ Students icon active on mobile bottom bar */}
          <BottomNavigationAction
            label="Students"
            value="students"
            icon={<PeopleOutlinedIcon sx={{ fontSize: 22 }} />}
          />
          <BottomNavigationAction
            label="More"
            value="more"
            icon={<MenuOutlinedIcon sx={{ fontSize: 22 }} />}
          />
        </BottomNavigation>
      </Paper>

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

        <Box sx={{ px: 2.5, pb: 2 }}>
          <Stack
            direction="row"
            justifyContent="space-between"
            alignItems="center"
          >
            <Stack direction="row" spacing={1.5} alignItems="center">
              <Avatar
                sx={{
                  width: 40,
                  height: 40,
                  bgcolor: isAdmin ? "primary.main" : "secondary.main",
                  fontSize: "0.95rem",
                  fontWeight: 700,
                }}
              >
                {user?.name?.[0]?.toUpperCase()}
              </Avatar>
              <Box>
                <Typography
                  variant="body2"
                  fontWeight={700}
                  sx={{ textTransform: isAdmin ? "none" : "uppercase" }}
                >
                  {user?.name}
                </Typography>
                <Typography
                  variant="caption"
                  sx={{
                    color: "text.secondary",
                    fontSize: "0.7rem",
                    textTransform: "uppercase",
                    fontWeight: 700,
                  }}
                >
                  {roleLabel}
                </Typography>
              </Box>
            </Stack>
            <IconButton
              onClick={() => setDrawerOpen(false)}
              size="small"
              sx={{ bgcolor: "action.hover" }}
            >
              <CloseOutlinedIcon sx={{ fontSize: 18 }} />
            </IconButton>
          </Stack>
        </Box>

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

        <Divider />

        <Box sx={{ p: 1.5 }}>
          <ListItemButton
            onClick={handleLogout}
            sx={{ borderRadius: 2, py: 1.2, color: "error.main" }}
          >
            <ListItemIcon sx={{ minWidth: 36 }}>
              <LogoutOutlinedIcon sx={{ fontSize: 20, color: "error.main" }} />
            </ListItemIcon>
            <ListItemText
              primary="Sign Out"
              primaryTypographyProps={{
                fontSize: "0.88rem",
                fontWeight: 700,
                color: "error.main",
              }}
            />
          </ListItemButton>
        </Box>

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
