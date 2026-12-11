import { useState } from "react";
import {
  AppBar,
  Toolbar,
  IconButton,
  Typography,
  Box,
  Tooltip,
  Avatar,
  Chip,
  Divider,
  ListItemIcon,
  Menu,
  MenuItem,
  Stack,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import MenuOutlinedIcon from "@mui/icons-material/MenuOutlined";
import ExitToAppOutlinedIcon from "@mui/icons-material/ExitToAppOutlined";
import LightModeOutlinedIcon from "@mui/icons-material/LightModeOutlined";
import DarkModeOutlinedIcon from "@mui/icons-material/DarkModeOutlined";
import { useNavigate } from "react-router-dom";
import useAuth from "../../hooks/useAuth";
import useSettings from "../../hooks/useSettings";
import useThemeMode from "../../hooks/useThemeMode";
import useSchoolProfile from "../../hooks/useSchoolProfile";
import SchoolInfoSheet from "./SchoolInfoSheet";
import { appleTokens } from "../../themes/appleTokens";



const getShortName = (fullName) => {
  if (!fullName) return "SCHOOL";
  const words = fullName.split(/\s+/).filter(Boolean);
  if (words.length <= 3) return words.join(" ").toUpperCase();
  const initials = words
    .slice(0, -1)
    .map((w) => w[0])
    .join("");
  return `${initials} ${words[words.length - 1]}`.toUpperCase();
};

const Topbar = ({ onMenuClick }) => {
  const navigate = useNavigate();
  const { user, logout, isAdmin } = useAuth();
  const { logo: SCHOOL_LOGO, schoolName: profileSchoolName } = useSchoolProfile();
  const { settings } = useSettings();
  const { isDark, toggleTheme } = useThemeMode();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));

  const tk = appleTokens(isDark);
  const isClassUser = user?.role === "class";

  const [schoolSheetOpen, setSchoolSheetOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  const sessionName =
    settings?.activeSession && typeof settings.activeSession === "object"
      ? settings.activeSession.name
      : null;

  const fullSchoolName =
    settings?.schoolName && settings.schoolName !== "Setup Required"
      ? settings.schoolName
      : profileSchoolName || "";

  const displayName = isMobile ? getShortName(fullSchoolName) : fullSchoolName;
  const classLabel = isClassUser
    ? String(user?.name || "Class").toUpperCase()
    : null;

  const [profileEl, setProfileEl] = useState(null);
  const initials =
    String(user?.name || "?")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join("")
      .toUpperCase() || "?";
  const roleLabel = isAdmin ? "Admin" : isClassUser ? "Class teacher" : "User";

  return (
    <>
      <AppBar
        position="fixed"
        elevation={0}
        sx={{
          bgcolor: isMobile ? tk.bar : alpha(tk.page, 0.82),
          backdropFilter: "saturate(180%) blur(20px)",
          WebkitBackdropFilter: "saturate(180%) blur(20px)",
          color: "text.primary",
          zIndex: (t) => t.zIndex.drawer + 1,
          width: "100%",
          borderBottom: isMobile ? `1px solid ${tk.line}` : "none",
        }}
      >
        <Toolbar
          sx={{
            gap: { xs: 0.75, sm: 1.5 },
            minHeight: "56px !important",
            px: { xs: 1.25, sm: 2, md: 2.5 },
          }}
        >
          {/* Desktop Hamburger */}
          {!isMobile && (
            <IconButton
              edge="start"
              onClick={onMenuClick}
              aria-label="Toggle menu"
              sx={{
                color: "text.secondary",
                "&:hover": { color: "text.primary", bgcolor: "action.hover" },
              }}
            >
              <MenuOutlinedIcon sx={{ fontSize: 22 }} />
            </IconButton>
          )}

          {/* School Brand (Clickable for Admin to open Info Sheet on all screens) */}
          <Box
            onClick={isAdmin ? () => setSchoolSheetOpen(true) : undefined}
            sx={{
              flex: { xs: 1, md: "none" },
              minWidth: 0,
              display: "flex",
              alignItems: "center",
              gap: 1.25,
              cursor: isAdmin ? "pointer" : "default",
              userSelect: "none",
            }}
          >
            <Box
              sx={{
                width: 36,
                height: 36,
                borderRadius: "11px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
                bgcolor: "#FFFFFF",
                boxShadow: tk.shadow,
                p: 0.5,
              }}
            >
              {SCHOOL_LOGO && (
                <Box
                  component="img"
                  src={SCHOOL_LOGO}
                  alt=""
                  sx={{ width: "100%", height: "100%", objectFit: "contain" }}
                />
              )}
            </Box>

            <Box sx={{ minWidth: 0, flex: { xs: 1, md: "none" } }}>
              <Typography
                sx={{
                  fontWeight: 700,
                  fontSize: { xs: "0.8rem", sm: "0.95rem" },
                  letterSpacing: "-0.01em",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  lineHeight: 1.2,
                }}
              >
                {displayName}
              </Typography>
              {classLabel && isMobile && (
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{
                    fontSize: "0.65rem",
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: "0.04em",
                    display: "block",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {classLabel}
                </Typography>
              )}
            </Box>
          </Box>

          {!isMobile && <Box sx={{ flex: 1 }} />}

          {/* Right Controls */}
          <Stack
            direction="row"
            alignItems="center"
            spacing={{ xs: 0.5, sm: 1 }}
          >
            {sessionName && !isMobile && (
              <Chip
                label={sessionName}
                size="small"
                sx={{
                  height: 28,
                  fontWeight: 600,
                  fontSize: "0.75rem",
                  borderRadius: 999,
                  bgcolor: tk.card,
                  boxShadow: tk.shadow,
                  color: tk.ink,
                }}
              />
            )}
            {sessionName && isMobile && (
              <Chip
                label={sessionName}
                size="small"
                sx={{
                  height: 22,
                  fontWeight: 700,
                  fontSize: "0.62rem",
                  bgcolor: tk.card,
                  color: "text.secondary",
                  "& .MuiChip-label": { px: 0.75 },
                }}
              />
            )}

            {/* Dark Mode Toggle */}
            <Tooltip title={isDark ? "Light mode" : "Dark mode"}>
              <IconButton
                onClick={toggleTheme}
                size="small"
                aria-label="Toggle theme"
                sx={{ color: tk.mute, mr: 0.5 }}
              >
                {isDark ? (
                  <LightModeOutlinedIcon sx={{ fontSize: 20 }} />
                ) : (
                  <DarkModeOutlinedIcon sx={{ fontSize: 20 }} />
                )}
              </IconButton>
            </Tooltip>

            {isMobile ? (
            <Tooltip title="Sign out">
              <IconButton
                onClick={handleLogout}
                size="small"
                aria-label="Sign out"
                sx={{
                  color: "error.main",
                  border: "1px solid",
                  borderColor: alpha(theme.palette.error.main, 0.35),
                  borderRadius: "50%",
                  width: 36,
                  height: 36,
                  "&:hover": { bgcolor: alpha(theme.palette.error.main, 0.1) },
                }}
              >
                <ExitToAppOutlinedIcon sx={{ fontSize: 18 }} />
              </IconButton>
            </Tooltip>
            ) : (
              <>
                <Tooltip title="Account">
                  <IconButton
                    onClick={(e) => setProfileEl(e.currentTarget)}
                    size="small"
                    aria-label="Account menu"
                    sx={{ p: 0.25 }}
                  >
                    <Avatar
                      sx={{
                        width: 34,
                        height: 34,
                        fontSize: "0.8rem",
                        fontWeight: 700,
                        bgcolor: isDark ? "#9B85DE" : "#654EA3",
                        color: "#FFFFFF",
                      }}
                    >
                      {initials}
                    </Avatar>
                  </IconButton>
                </Tooltip>
                <Menu
                  anchorEl={profileEl}
                  open={Boolean(profileEl)}
                  onClose={() => setProfileEl(null)}
                  anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
                  transformOrigin={{ vertical: "top", horizontal: "right" }}
                  slotProps={{ paper: { sx: { minWidth: 220, mt: 1 } } }}
                >
                  <Box sx={{ px: 2, py: 1.25 }}>
                    <Typography sx={{ fontWeight: 700, fontSize: "0.9rem", lineHeight: 1.3 }}>
                      {user?.name || "Account"}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {roleLabel}
                    </Typography>
                  </Box>
                  <Divider />
                  <MenuItem
                    onClick={() => {
                      setProfileEl(null);
                      handleLogout();
                    }}
                    sx={{ color: "error.main", mt: 0.5 }}
                  >
                    <ListItemIcon sx={{ color: "inherit", minWidth: 32 }}>
                      <ExitToAppOutlinedIcon fontSize="small" />
                    </ListItemIcon>
                    Sign out
                  </MenuItem>
                </Menu>
              </>
            )}
          </Stack>
        </Toolbar>
      </AppBar>

      {isAdmin && (
        <SchoolInfoSheet
          open={schoolSheetOpen}
          onClose={() => setSchoolSheetOpen(false)}
          settings={settings}
        />
      )}
    </>
  );
};

export default Topbar;
