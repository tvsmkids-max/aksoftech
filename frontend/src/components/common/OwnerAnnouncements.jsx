import { useState } from "react";
import { Alert, AlertTitle, Stack } from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import announcementApi from "../../api/announcementApi";

const KEY = "dismissed_announcements";
const readDismissed = () => {
  try { return JSON.parse(sessionStorage.getItem(KEY) || "[]"); } catch { return []; }
};

// Banner(s) from the platform owner. Closing one hides it for this browser session only.
export default function OwnerAnnouncements() {
  const [dismissed, setDismissed] = useState(readDismissed);
  const { data } = useQuery({
    queryKey: ["owner-announcements"],
    queryFn: () => announcementApi.list().then((r) => r.data.data || []),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
  const shown = (data || []).filter((a) => !dismissed.includes(a._id));
  if (!shown.length) return null;
  const close = (id) => {
    const next = [...dismissed, id];
    setDismissed(next);
    try { sessionStorage.setItem(KEY, JSON.stringify(next)); } catch { /* ignore */ }
  };
  return (
    <Stack spacing={1} sx={{ mb: 2 }}>
      {shown.map((a) => (
        <Alert key={a._id} severity={a.severity || "info"} onClose={() => close(a._id)} sx={{ borderRadius: "14px" }}>
          <AlertTitle sx={{ fontWeight: 700 }}>{a.title}</AlertTitle>
          <span style={{ whiteSpace: "pre-wrap" }}>{a.message}</span>
        </Alert>
      ))}
    </Stack>
  );
}
