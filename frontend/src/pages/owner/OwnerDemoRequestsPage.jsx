import { useEffect, useState } from "react";
import { Alert, Box, Button, Chip, CircularProgress, MenuItem, Select, Stack, Typography, useTheme } from "@mui/material";
import PhoneOutlinedIcon from "@mui/icons-material/PhoneOutlined";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import MailOutlineIcon from "@mui/icons-material/MailOutline";
import ownerApi from "../../api/ownerApi";
import { appleTokens, cardSx } from "../../themes/appleTokens";

const STATUSES = [
  ["", "All"],
  ["new", "New"],
  ["contacted", "Contacted"],
  ["done", "Done"],
];
const TONE = { new: "#FF9F0A", contacted: "#0A84FF", done: "#34C759" };
const RANGE = { "under-300": "Under 300", "300-800": "300 – 800", "800-1500": "800 – 1,500", "over-1500": "Over 1,500" };

const digits = (p) => String(p || "").replace(/\D/g, "");

const OwnerDemoRequestsPage = () => {
  const t = appleTokens(useTheme().palette.mode === "dark");
  const [filter, setFilter] = useState("");
  const [data, setData] = useState({ items: [], total: 0, newCount: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    ownerApi
      .listDemoRequests(filter ? { status: filter } : {})
      .then((res) => {
        if (!alive) return;
        setData(res.data?.data || { items: [], total: 0, newCount: 0 });
        setError("");
      })
      .catch(() => alive && setError("Could not load demo requests."))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [filter, tick]);

  const changeStatus = async (id, status) => {
    try {
      await ownerApi.setDemoRequestStatus(id, status);
      setTick((n) => n + 1);
    } catch {
      setError("Could not update the status.");
    }
  };

  return (
    <Box>
      <Stack direction="row" alignItems="baseline" spacing={1} sx={{ mb: 2 }}>
        <Typography component="h1" sx={{ fontWeight: 800, fontSize: "1.5rem", letterSpacing: "-0.02em", color: t.ink }}>Demo requests</Typography>
        {data.newCount > 0 && <Chip size="small" label={`${data.newCount} new`} sx={{ bgcolor: "#FF9F0A", color: "#fff", fontWeight: 700 }} />}
      </Stack>

      <Stack direction="row" spacing={1} sx={{ mb: 2, flexWrap: "wrap", rowGap: 1 }}>
        {STATUSES.map(([v, label]) => (
          <Chip key={v || "all"} label={label} clickable onClick={() => { setLoading(true); setFilter(v); }} color={filter === v ? "primary" : "default"} variant={filter === v ? "filled" : "outlined"} />
        ))}
      </Stack>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {loading && <Box sx={{ textAlign: "center", py: 5 }}><CircularProgress size={28} /></Box>}
      {!loading && !data.items.length && !error && (
        <Typography sx={{ color: t.mute, textAlign: "center", py: 5 }}>No requests yet. They appear here when a school fills the form on the Pricing page.</Typography>
      )}

      <Stack spacing={1.5}>
        {data.items.map((r) => (
          <Box key={r._id} sx={{ ...cardSx(t), p: 2 }}>
            <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontWeight: 700, color: t.ink, wordBreak: "break-word" }}>{r.schoolName}</Typography>
                <Typography sx={{ fontSize: "0.85rem", color: t.mute }}>
                  {r.contactName}{r.city ? ` · ${r.city}` : ""}
                </Typography>
              </Box>
              <Select size="small" value={r.status} onChange={(e) => changeStatus(r._id, e.target.value)} sx={{ minWidth: 118, fontWeight: 700, color: TONE[r.status], borderRadius: 99, "& fieldset": { borderColor: TONE[r.status] } }}>
                <MenuItem value="new">New</MenuItem>
                <MenuItem value="contacted">Contacted</MenuItem>
                <MenuItem value="done">Done</MenuItem>
              </Select>
            </Stack>

            <Typography sx={{ fontSize: "0.8rem", color: t.mute, mt: 1 }}>
              {[r.plan && `Plan: ${r.plan}`, r.studentRange && `Students: ${RANGE[r.studentRange]}`, new Date(r.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })].filter(Boolean).join(" · ")}
            </Typography>
            {r.message && <Typography sx={{ mt: 1, fontSize: "0.88rem", color: t.ink, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{r.message}</Typography>}

            <Stack direction="row" spacing={1} sx={{ mt: 1.5, flexWrap: "wrap", rowGap: 1 }}>
              <Button size="small" variant="outlined" startIcon={<PhoneOutlinedIcon />} href={`tel:${r.phone}`} sx={{ borderRadius: 99, textTransform: "none" }}>{r.phone}</Button>
              <Button size="small" variant="outlined" startIcon={<WhatsAppIcon />} href={`https://wa.me/${digits(r.phone)}`} target="_blank" rel="noopener noreferrer" sx={{ borderRadius: 99, textTransform: "none" }}>WhatsApp</Button>
              {r.email && <Button size="small" variant="outlined" startIcon={<MailOutlineIcon />} href={`mailto:${r.email}`} sx={{ borderRadius: 99, textTransform: "none" }}>Email</Button>}
            </Stack>
          </Box>
        ))}
      </Stack>
    </Box>
  );
};

export default OwnerDemoRequestsPage;
