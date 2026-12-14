import { Box, Typography } from "@mui/material";
import useThemeMode from "../../hooks/useThemeMode";
import { appleTokens } from "../../themes/appleTokens";

export const greetingText = (d = new Date()) => {
  const h = d.getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};

export const fullDate = (d = new Date()) =>
  d.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

// "Good morning, Name" with the full date underneath. `right` is optional (e.g. a session chip).
const GreetingHeader = ({ name, right = null, sx }) => {
  const t = appleTokens(useThemeMode().isDark);
  return (
    <Box sx={{ mb: 2.5, display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 1.5, ...sx }}>
      <Box sx={{ minWidth: 0 }}>
        <Typography
          component="h1"
          sx={{ fontWeight: 700, fontSize: { xs: "1.6rem", sm: "2rem" }, letterSpacing: "-0.025em", lineHeight: 1.15, color: t.ink, wordBreak: "break-word" }}
        >
          {greetingText()}{name ? `, ${name}` : ""}
        </Typography>
        <Typography sx={{ mt: 0.5, fontSize: { xs: "0.88rem", sm: "0.95rem" }, color: t.mute }}>{fullDate()}</Typography>
      </Box>
      {right}
    </Box>
  );
};

export default GreetingHeader;
