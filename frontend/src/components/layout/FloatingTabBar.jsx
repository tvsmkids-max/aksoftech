import { Box, Paper, Typography, useTheme } from "@mui/material";
import { appleTokens } from "../../themes/appleTokens";

// Floating pill tab bar used on phones for admin, teacher and owner.
// items: [{ value, label, icon }]; active highlights one tab.
const FloatingTabBar = ({ items, active, onChange }) => {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";
  const t = appleTokens(isDark);

  return (
    <Box
      component="nav"
      aria-label="Main"
      sx={{
        position: "fixed",
        left: 0,
        right: 0,
        bottom: "calc(10px + env(safe-area-inset-bottom))",
        zIndex: 1100,
        display: { xs: "flex", md: "none" },
        justifyContent: "center",
        px: 1.5,
        pointerEvents: "none",
      }}
    >
      <Paper
        elevation={0}
        sx={{
          pointerEvents: "auto",
          width: "100%",
          maxWidth: 440,
          display: "flex",
          alignItems: "center",
          gap: 0.25,
          p: 0.75,
          borderRadius: "40px",
          bgcolor: isDark ? "rgba(28,28,33,0.92)" : "#FFFFFF",
          backdropFilter: "saturate(180%) blur(18px)",
          WebkitBackdropFilter: "saturate(180%) blur(18px)",
          border: isDark ? `1px solid ${t.line}` : "1px solid rgba(101,78,163,0.16)",
          boxShadow: isDark ? "0 8px 28px rgba(0,0,0,0.55)" : "0 12px 32px rgba(60,40,110,0.22), 0 2px 8px rgba(0,0,0,0.10)",
          overflow: "hidden",
        }}
      >
        {items.map((it) => {
          const on = it.value === active;
          return (
            <Box
              key={it.value}
              role="button"
              tabIndex={0}
              aria-label={it.label}
              aria-current={on ? "page" : undefined}
              onClick={() => onChange(it.value)}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onChange(it.value)}
              sx={{
                flex: 1,
                minWidth: 0,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: 0.2,
                py: 0.85,
                borderRadius: "34px",
                cursor: "pointer",
                userSelect: "none",
                color: on ? t.brand : t.mute,
                bgcolor: on ? t.brandSoft : "transparent",
                transition: "background-color .18s ease, color .18s ease",
                WebkitTapHighlightColor: "transparent",
                "& svg": { fontSize: 24 },
              }}
            >
              {it.icon}
              <Typography
                component="span"
                sx={{ fontSize: "0.66rem", lineHeight: 1.1, fontWeight: on ? 700 : 600, maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
              >
                {it.label}
              </Typography>
            </Box>
          );
        })}
      </Paper>
    </Box>
  );
};

export default FloatingTabBar;
