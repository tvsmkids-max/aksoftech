import { Box, Stack, Typography, useTheme } from "@mui/material";
import BeachAccessOutlinedIcon from "@mui/icons-material/BeachAccessOutlined";
import WbSunnyOutlinedIcon from "@mui/icons-material/WbSunnyOutlined";
import EventAvailableOutlinedIcon from "@mui/icons-material/EventAvailableOutlined";
import { appleTokens, cardSx } from "../../themes/appleTokens";

/**
 * Holiday / non-working day card.
 *   isHoliday: true = declared holiday, false = weekly off
 *   holiday: { name, type, description }
 *   today: { date, dayName }
 *   nextWorkingDay: { date, dayName, label }
 *   compact: smaller single-row version
 */
const HolidayBanner = ({ isHoliday, holiday, today, nextWorkingDay, compact = false }) => {
  const isDark = useTheme().palette.mode === "dark";
  const t = appleTokens(isDark);

  const tone = isHoliday ? "#34C759" : "#0A84FF";
  const Icon = isHoliday ? BeachAccessOutlinedIcon : WbSunnyOutlinedIcon;
  const title = isHoliday ? holiday?.name || "Holiday" : today?.dayName || "Weekly off";
  const kind = isHoliday ? holiday?.type || "Holiday" : "Non-working day";
  const message = isHoliday
    ? holiday?.description || "No attendance required today."
    : "No attendance required today. Enjoy your day off!";

  const dateText = today?.date
    ? new Date(today.date).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })
    : "";

  const tile = (size, icon) => (
    <Box
      sx={{
        width: size,
        height: size,
        borderRadius: `${Math.round(size * 0.3)}px`,
        bgcolor: tone,
        color: "#fff",
        display: "grid",
        placeItems: "center",
        flexShrink: 0,
        "& svg": { fontSize: Math.round(size * 0.52) },
      }}
    >
      {icon}
    </Box>
  );

  if (compact) {
    return (
      <Box sx={{ ...cardSx(t), p: 1.5, display: "flex", alignItems: "center", gap: 1.5 }}>
        {tile(40, <Icon />)}
        <Box sx={{ minWidth: 0 }}>
          <Typography noWrap sx={{ fontWeight: 700, fontSize: "0.92rem", color: t.ink }}>{title}</Typography>
          <Typography noWrap sx={{ fontSize: "0.75rem", color: t.mute }}>
            {kind}{dateText ? ` · ${dateText}` : ""}
          </Typography>
        </Box>
      </Box>
    );
  }

  return (
    <Box sx={{ ...cardSx(t), p: { xs: 2.25, sm: 3 } }}>
      <Stack direction="row" spacing={2} alignItems="center">
        {tile(56, <Icon />)}
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography
            component="h2"
            sx={{ fontWeight: 700, fontSize: { xs: "1.25rem", sm: "1.55rem" }, letterSpacing: "-0.02em", lineHeight: 1.15, color: t.ink, wordBreak: "break-word" }}
          >
            {title}
          </Typography>
          {dateText && <Typography sx={{ fontSize: "0.85rem", color: t.mute, mt: 0.25 }}>{dateText}</Typography>}
        </Box>
        <Box
          sx={{
            display: { xs: "none", sm: "inline-flex" },
            px: 1.5,
            py: 0.5,
            borderRadius: 999,
            fontSize: "0.78rem",
            fontWeight: 700,
            color: tone,
            bgcolor: isDark ? "rgba(255,255,255,0.08)" : `${tone}1A`,
          }}
        >
          {kind}
        </Box>
      </Stack>

      <Typography sx={{ mt: 2, fontSize: "0.95rem", color: t.ink, lineHeight: 1.5 }}>{message}</Typography>

      {nextWorkingDay && (
        <Stack
          direction="row"
          spacing={1}
          alignItems="center"
          sx={{ mt: 2, px: 1.5, py: 1, borderRadius: "14px", bgcolor: t.page, width: "fit-content", maxWidth: "100%" }}
        >
          <EventAvailableOutlinedIcon sx={{ fontSize: 18, color: tone }} />
          <Typography sx={{ fontSize: "0.82rem", color: t.mute }}>
            Next working day{" "}
            <Box component="span" sx={{ fontWeight: 700, color: t.ink }}>
              {nextWorkingDay.label || nextWorkingDay.dayName}
            </Box>
          </Typography>
        </Stack>
      )}
    </Box>
  );
};

export default HolidayBanner;
