// Look shared by the header, sidebar, footer and dashboards. Reads the current
// light/dark mode so every surface adapts when the theme is switched.
export const BRAND = { light: "#654EA3", dark: "#9B85DE" };

export const appleTokens = (isDark) => ({
  brand: isDark ? BRAND.dark : BRAND.light,
  onBrand: isDark ? "#14101F" : "#FFFFFF",
  brandSoft: isDark ? "rgba(155,133,222,0.18)" : "#EFEAF8",
  page: isDark ? "#0C0C10" : "#F5F5F7",
  card: isDark ? "#1C1C21" : "#FFFFFF",
  ink: isDark ? "#F5F5F7" : "#1D1D1F",
  mute: isDark ? "#9A9AA2" : "#6E6E73",
  line: isDark ? "rgba(255,255,255,0.10)" : "rgba(0,0,0,0.08)",
  bar: isDark ? "rgba(12,12,16,0.78)" : "rgba(245,245,247,0.82)",
  side: isDark ? "#131317" : "#FBFBFD",
  track: isDark ? "#34304A" : "#E5E1F0",
  shadow: isDark ? "0 0 0 1px rgba(255,255,255,0.05)" : "0 1px 2px rgba(0,0,0,0.04), 0 8px 24px rgba(0,0,0,0.05)",
  ok: isDark ? "#5DDC7F" : "#1E8E3E",
  okBg: isDark ? "rgba(52,199,89,0.16)" : "#E3F8E9",
  warn: isDark ? "#FFB84D" : "#B26A00",
  warnBg: isDark ? "rgba(255,159,10,0.16)" : "#FFF4E0",
  bad: isDark ? "#FF6B61" : "#D70015",
  badBg: isDark ? "rgba(255,59,48,0.18)" : "#FFE5E3",
});

// Card surface used by every dashboard block.
export const cardSx = (t) => ({
  bgcolor: t.card,
  borderRadius: "22px",
  border: "none",
  boxShadow: t.shadow,
  overflow: "hidden",
});

export const pillBtnSx = (t) => ({
  borderRadius: 999,
  bgcolor: t.brand,
  color: t.onBrand,
  fontWeight: 600,
  boxShadow: "none",
  textTransform: "none",
  "&:hover": { bgcolor: t.brand, opacity: 0.9, boxShadow: "none" },
});
