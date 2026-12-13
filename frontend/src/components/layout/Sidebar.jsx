import { useMemo, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  Drawer,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Box,
  Collapse,
  Menu,
  MenuItem,
  Tooltip,
  alpha,
  useTheme,
} from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import { examMenuPathFor } from "../../utils/routeAccess";
import useAuth from "../../hooks/useAuth";
import useThemeMode from "../../hooks/useThemeMode";
import NewBadge from "../common/NewBadge";
import { appleTokens } from "../../themes/appleTokens";
import { adminNav, teacherNav } from "./navConfig";

const leavesOf = (entry) => (entry.children ? entry.children : [entry]);

const SidebarContent = ({ collapsed }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const theme = useTheme();
  const { user } = useAuth();
  const { isDark } = useThemeMode();

  const navItems = useMemo(() => (user?.role === "admin" ? adminNav : teacherNav), [user?.role]);
  const allPaths = useMemo(() => navItems.flatMap(leavesOf).map((l) => l.path), [navItems]);

  const isActive = (path) => {
    if (path === "/dashboard" || path === "/teacher/dashboard") return location.pathname === path;
    const current = location.pathname;
    const examMenu = examMenuPathFor(current);
    if (examMenu) return path === examMenu;
    if (current === path) return true;
    if (current.startsWith(path + "/")) {
      const moreSpecificExists = allPaths.some((p) => p !== path && p.startsWith(path + "/") && current.startsWith(p));
      return !moreSpecificExists;
    }
    return false;
  };

  const activeGroupId = navItems.find((e) => e.children && e.children.some((c) => isActive(c.path)))?.id || null;

  // One group open at a time; moving to a page opens its group.
  // A manual open/close only lasts until the next page change, then the page's own group opens.
  const [manual, setManual] = useState(null); // { id, pathname }
  const openId = manual && manual.pathname === location.pathname ? manual.id : activeGroupId;
  const setOpenId = (id) => setManual({ id, pathname: location.pathname });

  // Collapsed rail: groups open as a small menu beside the icon.
  const [flyout, setFlyout] = useState(null); // { id, anchor }

  // Colours come from the theme so light and dark stay in step with the rest of the app.
  const tk = appleTokens(isDark);
  const accent = tk.brand;
  const sidebarBg = tk.side;
  const borderColor = tk.line;
  const idle = tk.mute;
  const strong = tk.ink;
  const hoverBg = theme.palette.action.hover;
  const activeBg = tk.brandSoft;
  const focusRing = `2px solid ${alpha(accent, 0.6)}`;

  const rowSx = (active, extra = {}) => ({
    mx: 1,
    mb: 0.25,
    borderRadius: "12px",
    minHeight: 40,
    color: active ? accent : idle,
    bgcolor: active ? activeBg : "transparent",
    transition: "background-color .15s ease, color .15s ease",
    "&:hover": { bgcolor: active ? activeBg : hoverBg, color: strong },
    "&.Mui-focusVisible": { outline: focusRing, outlineOffset: -2 },
    ...extra,
  });
  const labelProps = (active, size = "0.86rem") => ({
    fontSize: size,
    fontWeight: active ? 700 : 500,
    letterSpacing: "-0.01em",
    noWrap: true,
    color: "inherit",
  });
  // The accent bar that marks where you are.
  const bar = () => ({
    position: "absolute",
    left: 0,
    top: 8,
    bottom: 8,
    width: 3,
    borderRadius: 3,
    bgcolor: accent,
    opacity: 0,
    transition: "opacity .15s ease",
  });

  const go = (path) => {
    setFlyout(null);
    navigate(path);
  };

  const renderLink = (item, { child = false } = {}) => {
    const active = isActive(item.path);
    const link = (
      <ListItemButton
        key={item.path}
        component="a"
        href={item.path}
        onClick={(e) => {
          e.preventDefault();
          go(item.path);
        }}
        aria-current={active ? "page" : undefined}
        sx={rowSx(active, {
          position: "relative",
          minHeight: child ? 36 : 42,
          pl: child ? 1.5 : collapsed ? 1.25 : 1.75,
          pr: 1.5,
          justifyContent: collapsed ? "center" : "flex-start",
        })}
      >
        <Box component="span" sx={bar(active)} />
        {!child && (
          <ListItemIcon sx={{ color: active ? accent : "inherit", minWidth: collapsed ? "unset" : 36, "& svg": { fontSize: "1.25rem" } }}>
            {item.icon}
          </ListItemIcon>
        )}
        {!collapsed && <ListItemText primary={item.label} primaryTypographyProps={labelProps(active, child ? "0.82rem" : "0.88rem")} />}
        {item.isNew && <NewBadge corner={collapsed && !child} sx={collapsed ? undefined : { ml: 0.75, flexShrink: 0 }} />}
      </ListItemButton>
    );
    return collapsed && !child ? (
      <Tooltip key={item.path} title={item.label} placement="right" arrow>
        {link}
      </Tooltip>
    ) : (
      link
    );
  };

  const renderGroup = (group) => {
    const within = group.id === activeGroupId;
    const open = !collapsed && openId === group.id;
    const hasNew = group.children.some((c) => c.isNew);
    const header = (
      <ListItemButton
        onClick={(e) => (collapsed ? setFlyout({ id: group.id, anchor: e.currentTarget }) : setOpenId(open ? null : group.id))}
        aria-expanded={collapsed ? flyout?.id === group.id : open}
        aria-controls={`nav-group-${group.id}`}
        aria-haspopup={collapsed ? "menu" : undefined}
        sx={rowSx(within && !open, { minHeight: 42, pl: collapsed ? 1.25 : 1.75, pr: 1.25, justifyContent: collapsed ? "center" : "flex-start", position: "relative", color: within ? strong : idle })}
      >
        <Box component="span" sx={bar(within && (collapsed || !open))} />
        <ListItemIcon sx={{ color: within ? accent : "inherit", minWidth: collapsed ? "unset" : 36, "& svg": { fontSize: "1.25rem" } }}>{group.icon}</ListItemIcon>
        {!collapsed && (
          <>
            <ListItemText primary={group.label} primaryTypographyProps={labelProps(within, "0.88rem")} />
            {hasNew && !open && <NewBadge sx={{ mr: 0.75, flexShrink: 0 }} />}
            <ExpandMoreIcon sx={{ fontSize: "1.15rem", opacity: 0.7, transition: "transform .2s ease", transform: open ? "rotate(180deg)" : "none" }} />
          </>
        )}
        {collapsed && hasNew && <NewBadge corner />}
      </ListItemButton>
    );
    return (
      <Box key={group.id}>
        {collapsed ? (
          <Tooltip title={group.label} placement="right" arrow>
            {header}
          </Tooltip>
        ) : (
          header
        )}
        {!collapsed && (
          <Collapse in={open} timeout="auto" unmountOnExit>
            <List
              id={`nav-group-${group.id}`}
              disablePadding
              sx={{ ml: 3.25, mr: 1, pl: 0, borderLeft: `1px solid ${borderColor}`, mb: 0.5 }}
            >
              {group.children.map((c) => renderLink(c, { child: true }))}
            </List>
          </Collapse>
        )}
      </Box>
    );
  };

  const flyoutGroup = flyout ? navItems.find((e) => e.id === flyout.id) : null;

  return (
    <Box
      component="nav"
      aria-label="Main navigation"
      sx={{ height: "100%", display: "flex", flexDirection: "column", bgcolor: sidebarBg, overflow: "hidden", borderRight: `1px solid ${borderColor}` }}
    >
      <Box
        sx={{
          flex: 1,
          overflowY: "auto",
          overflowX: "hidden",
          pt: 1.5,
          pb: 2,
          "&::-webkit-scrollbar": { width: 4 },
          "&::-webkit-scrollbar-thumb": { bgcolor: theme.palette.divider, borderRadius: 2 },
        }}
      >
        <List dense disablePadding>
          {navItems.map((entry) => (entry.children ? renderGroup(entry) : renderLink(entry)))}
        </List>
      </Box>

      <Menu
        open={!!flyoutGroup}
        anchorEl={flyout?.anchor}
        onClose={() => setFlyout(null)}
        anchorOrigin={{ vertical: "top", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "left" }}
        slotProps={{ paper: { sx: { ml: 1, minWidth: 190, border: `1px solid ${borderColor}`, backgroundImage: "none" } } }}
      >
        {flyoutGroup && (
          <MenuItem disabled sx={{ opacity: "1 !important", fontSize: "0.7rem", fontWeight: 800, letterSpacing: "0.1em", textTransform: "uppercase", color: idle, minHeight: 32 }}>
            {flyoutGroup.label}
          </MenuItem>
        )}
        {flyoutGroup?.children.map((c) => {
          const active = isActive(c.path);
          return (
            <MenuItem
              key={c.path}
              selected={active}
              onClick={() => go(c.path)}
              sx={{ fontSize: "0.85rem", fontWeight: active ? 700 : 500, "&.Mui-selected": { bgcolor: activeBg }, "&.Mui-selected:hover": { bgcolor: activeBg } }}
            >
              {c.label}
              {c.isNew && <NewBadge sx={{ ml: 1 }} />}
            </MenuItem>
          );
        })}
      </Menu>
    </Box>
  );
};

const Sidebar = ({ drawerWidth, collapsed }) => (
  <Drawer
    variant="permanent"
    sx={{
      display: { xs: "none", md: "block" },
      width: drawerWidth,
      flexShrink: 0,
      "& .MuiDrawer-paper": {
        width: drawerWidth,
        boxSizing: "border-box",
        border: "none",
        transition: "width 0.2s ease",
        overflow: "hidden",
        top: 64,
        height: "calc(100vh - 64px)",
      },
    }}
  >
    <SidebarContent collapsed={collapsed} />
  </Drawer>
);

export default Sidebar;
