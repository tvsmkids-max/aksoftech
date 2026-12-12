import { createTheme } from "@mui/material/styles";

// ─── SHARED TYPOGRAPHY & TOKENS ───
const TYPOGRAPHY = {
  fontFamily: '"Inter", "Roboto", "Helvetica", "Arial", sans-serif',
  h4: { fontSize: "1.5rem", fontWeight: 700, letterSpacing: "-0.01em" },
  h5: { fontSize: "1.25rem", fontWeight: 600 },
  h6: { fontSize: "1rem", fontWeight: 600 },
  body1: { fontSize: "0.95rem", lineHeight: 1.5, letterSpacing: "-0.01em" },
  body2: { fontSize: "0.85rem", lineHeight: 1.5 },
  button: { fontWeight: 600, textTransform: "none" },
  caption: { letterSpacing: "0.02em" },
};

// Small radius: sx `borderRadius: n` multiplies this (2 => 12px, 3 => 18px).
const SHAPE = { borderRadius: 6 };

const SHARED_COMPONENTS = {
  MuiPaper: {
    defaultProps: { elevation: 0 },
    styleOverrides: {
      root: ({ theme }) => ({
        "&.MuiPaper-rounded": { borderRadius: 16 },
        "&.MuiPaper-elevation0": {
          border: "none",
          boxShadow:
            theme.palette.mode === "dark"
              ? "0 0 0 1px rgba(255,255,255,0.06)"
              : "0 1px 2px rgba(0,0,0,0.04), 0 6px 20px rgba(0,0,0,0.05)",
        },
        "&.MuiPaper-outlined": {
          border: `1px solid ${theme.palette.divider}`,
          boxShadow: "none",
        },
      }),
    },
  },
  MuiButton: {
    styleOverrides: {
      root: { borderRadius: 999, padding: "7px 20px", boxShadow: "none" },
      sizeSmall: { padding: "4px 14px" },
      sizeLarge: { padding: "10px 26px" },
      contained: {
        boxShadow: "none",
        "&:hover": { boxShadow: "none", opacity: 0.92 },
      },
    },
  },
  MuiToggleButton: {
    styleOverrides: { root: { textTransform: "none", fontWeight: 600 } },
  },
  MuiTextField: {
    styleOverrides: {
      root: { "& .MuiOutlinedInput-root": { borderRadius: 12 } },
    },
  },
  MuiOutlinedInput: {
    styleOverrides: { root: { borderRadius: 12 } },
  },
  MuiChip: {
    styleOverrides: { root: { fontWeight: 600, borderRadius: 999 } },
  },
  MuiCard: {
    styleOverrides: { root: { borderRadius: 16 } },
  },
  MuiDialog: {
    styleOverrides: { paper: { borderRadius: 22 } },
  },
  MuiTableCell: {
    styleOverrides: { head: { fontWeight: 600 } },
  },
  MuiMenu: {
    defaultProps: { disableAutoFocusItem: false },
    styleOverrides: { paper: { borderRadius: 14, padding: "4px" } },
  },
};

// ═══════════════════════════════════════════════════════════
//  LIGHT THEME (Premium SaaS Look)
// ═══════════════════════════════════════════════════════════
export const lightTheme = createTheme({
  palette: {
    mode: "light",
    primary: {
      main: "#654EA3", // Brand purple
      light: "#8B76C4",
      dark: "#4B3880",
      contrastText: "#FFFFFF",
    },
    secondary: {
      main: "#9B85DE", // Soft violet accent
      light: "#B3A0EA",
      dark: "#654EA3",
      contrastText: "#FFFFFF",
    },
    success: {
      main: "#10B981",
      light: "#34D399",
      dark: "#059669",
      contrastText: "#FFF",
    },
    warning: {
      main: "#F59E0B",
      light: "#FBBF24",
      dark: "#D97706",
      contrastText: "#FFF",
    },
    error: {
      main: "#EF4444",
      light: "#F87171",
      dark: "#DC2626",
      contrastText: "#FFF",
    },
    info: {
      main: "#B3A0EA",
      light: "#C4B5F0",
      dark: "#9B85DE",
      contrastText: "#FFF",
    },
    background: {
      default: "#F5F5F7", // Soft Apple-style grey
      paper: "#FFFFFF",
    },
    text: {
      primary: "#1D1D1F",
      secondary: "#6E6E73",
      disabled: "#9A9AA2",
    },
    divider: "rgba(0, 0, 0, 0.08)",
    action: {
      hover: "rgba(0, 0, 0, 0.04)",
      selected: "rgba(101, 78, 163, 0.10)",
      disabled: "rgba(15, 23, 42, 0.26)",
      disabledBackground: "rgba(15, 23, 42, 0.08)",
    },
  },
  typography: TYPOGRAPHY,
  shape: SHAPE,
  components: {
    ...SHARED_COMPONENTS,
    MuiCard: {
      styleOverrides: {
        root: {
          ...SHARED_COMPONENTS.MuiCard.styleOverrides.root,
          border: "none",
          boxShadow: "0 1px 2px rgba(0,0,0,0.04), 0 6px 20px rgba(0,0,0,0.05)",
        },
      },
    },
    MuiMenu: {
      styleOverrides: {
        paper: {
          ...SHARED_COMPONENTS.MuiMenu.styleOverrides.paper,
          boxShadow: "0px 8px 28px rgba(0, 0, 0, 0.12)",
          border: "none",
        },
      },
    },
  },
});

// ═══════════════════════════════════════════════════════════
//  DARK THEME (Soft Charcoal)
// ═══════════════════════════════════════════════════════════
export const darkTheme = createTheme({
  palette: {
    mode: "dark",
    primary: {
      main: "#9B85DE",
      light: "#B8A8EA",
      dark: "#7C65C4",
      contrastText: "#14101F",
    },
    secondary: {
      main: "#0EA5E9",
      light: "#38BDF8",
      dark: "#0284C7",
      contrastText: "#FFFFFF",
    },
    success: {
      main: "#10B981",
      light: "#34D399",
      dark: "#059669",
      contrastText: "#FFF",
    },
    warning: {
      main: "#F59E0B",
      light: "#FBBF24",
      dark: "#D97706",
      contrastText: "#FFF",
    },
    error: {
      main: "#EF4444",
      light: "#F87171",
      dark: "#DC2626",
      contrastText: "#FFF",
    },
    info: {
      main: "#0EA5E9",
      light: "#38BDF8",
      dark: "#0284C7",
      contrastText: "#FFF",
    },
    background: {
      default: "#0C0C10",
      paper: "#1C1C21",
    },
    text: {
      primary: "#F5F5F7",
      secondary: "#9A9AA2",
      disabled: "#64748B",
    },
    divider: "rgba(255, 255, 255, 0.10)",
    action: {
      hover: "rgba(255, 255, 255, 0.05)",
      selected: "rgba(155, 133, 222, 0.18)",
      disabled: "rgba(255, 255, 255, 0.2)",
      disabledBackground: "rgba(255, 255, 255, 0.05)",
    },
  },
  typography: TYPOGRAPHY,
  shape: SHAPE,
  components: {
    ...SHARED_COMPONENTS,
    MuiCard: {
      styleOverrides: {
        root: {
          ...SHARED_COMPONENTS.MuiCard.styleOverrides.root,
          border: "none",
          boxShadow: "0 0 0 1px rgba(255,255,255,0.06)",
          backgroundImage: "none",
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: { backgroundImage: "none" },
      },
    },
    MuiTextField: {
      styleOverrides: {
        root: {
          "& .MuiOutlinedInput-root": {
            borderRadius: 12,
            "& fieldset": { borderColor: "rgba(255,255,255,0.16)" },
            "&:hover fieldset": { borderColor: "rgba(255,255,255,0.28)" },
            "&.Mui-focused fieldset": { borderColor: "#9B85DE" },
          },
        },
      },
    },
    MuiMenu: {
      styleOverrides: {
        paper: {
          ...SHARED_COMPONENTS.MuiMenu.styleOverrides.paper,
          backgroundColor: "#1C1C21",
          border: "1px solid rgba(255,255,255,0.10)",
          boxShadow: "0px 10px 38px rgba(0,0,0,0.5)",
        },
      },
    },
  },
});
