import { useState } from "react";
import { Box, IconButton, Typography } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import CampaignOutlinedIcon from "@mui/icons-material/CampaignOutlined";
import { useQuery } from "@tanstack/react-query";
import noticeApi from "../../../api/noticeApi";
import useThemeMode from "../../../hooks/useThemeMode";
import { appleTokens, cardSx, BRAND } from "../../../themes/appleTokens";

const KEY = "sams_closed_notices";
const read = () => {
  try { return JSON.parse(sessionStorage.getItem(KEY) || "[]"); } catch { return []; }
};

/** Notices published by the school admin. A teacher can close one until the next login. */
export default function TeacherNotices() {
  const { isDark } = useThemeMode();
  const t = appleTokens(isDark);
  const [closed, setClosed] = useState(read);
  const { data } = useQuery({
    queryKey: ["teacher-notices"],
    queryFn: async () => (await noticeApi.active()).data?.data || [],
    staleTime: 60 * 1000,
  });
  // The id includes the edit time, so an edited notice shows again.
  const idOf = (n) => `${n._id}:${n.updatedAt}`;
  const shown = (data || []).filter((n) => !closed.includes(idOf(n)));
  if (shown.length === 0) return null;

  const close = (n) => {
    const next = [...closed, idOf(n)];
    setClosed(next);
    try { sessionStorage.setItem(KEY, JSON.stringify(next)); } catch { /* ignore */ }
  };

  return (
    <Box sx={{ mb: 3, display: "grid", gap: 1.5 }}>
      {shown.map((n) => (
        <Box key={n._id} sx={{ ...cardSx(t), p: 2, display: "flex", gap: 1.5, alignItems: "flex-start" }}>
          <Box sx={{ color: isDark ? BRAND.dark : BRAND.light, mt: 0.25, display: "flex" }}><CampaignOutlinedIcon /></Box>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography sx={{ fontWeight: 700, color: t.ink }}>{n.title}</Typography>
            <Typography variant="body2" sx={{ color: t.mute, whiteSpace: "pre-wrap", mt: 0.25 }}>{n.message}</Typography>
          </Box>
          <IconButton size="small" aria-label="Close notice" onClick={() => close(n)}><CloseIcon fontSize="small" /></IconButton>
        </Box>
      ))}
    </Box>
  );
}
