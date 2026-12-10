import { Box, Link, Typography } from "@mui/material";
import useThemeMode from "../../hooks/useThemeMode";
import { appleTokens } from "../../themes/appleTokens";
import { APP_VERSION } from "../../utils/constants";

// Product/brand details only. Nothing about the school appears here.
export default function AppFooter() {
  const { isDark } = useThemeMode();
  const t = appleTokens(isDark);
  const link = { color: "inherit", textDecoration: "none", "&:hover": { color: t.brand } };
  return (
    <Box
      component="footer"
      sx={{
        mt: "auto",
        borderTop: `1px solid ${t.line}`,
        bgcolor: t.bar,
        backdropFilter: "blur(20px)",
        WebkitBackdropFilter: "blur(20px)",
        px: 2,
        py: 1.25,
        textAlign: "center",
        color: t.mute,
      }}
    >
      <Typography sx={{ fontSize: "0.78rem", lineHeight: 1.6 }}>
        Powered by <b style={{ color: t.ink }}>AKSOFTECH</b> - Software Solutions
        <Box component="span" sx={{ mx: 0.75 }}>·</Box>
        <Link href="mailto:01abhishekwani@gmail.com" sx={link}>01abhishekwani@gmail.com</Link>
        <Box component="span" sx={{ mx: 0.75 }}>·</Box>
        <Link href="tel:+918827587252" sx={link}>+91 8827587252</Link>
        <Box component="span" sx={{ mx: 0.75 }}>·</Box>v{APP_VERSION}
      </Typography>
    </Box>
  );
}
