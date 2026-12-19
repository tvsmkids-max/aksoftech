import { useState } from "react";
import { Alert, Box, Button, Checkbox, Chip, FormControlLabel, LinearProgress, Paper, Stack, TextField, Typography } from "@mui/material";
import CloudDownloadOutlinedIcon from "@mui/icons-material/CloudDownloadOutlined";
import RestoreOutlinedIcon from "@mui/icons-material/RestoreOutlined";
import ownerApi from "../../api/ownerApi";
import { downloadBlob, filenameFrom } from "./ownerFormat";
import { readBackupFile } from "./SchoolBackupTab";

const msgOf = (e, fb) => e.response?.data?.message || fb;

// Whole-platform backup: every school and the platform records in one file.
export default function OwnerSystemBackupPage() {
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");
  const [file, setFile] = useState(null);
  const [plan, setPlan] = useState([]); // [{ code, name, schoolId|null, backup, state, note }]
  const [overwrite, setOverwrite] = useState(false);
  const [confirm, setConfirm] = useState("");

  const download = async () => {
    setBusy("download"); setErr(""); setOk("");
    try {
      const res = await ownerApi.downloadSystemBackup();
      downloadBlob(res.data, filenameFrom(res, "system-backup.json"));
      setOk("System backup downloaded. It contains every school's data: store it safely.");
    } catch (e) { setErr(msgOf(e, "The system backup could not be created. Please try again.")); } finally { setBusy(""); }
  };

  const pick = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    setErr(""); setOk(""); setFile(null); setPlan([]); setConfirm("");
    if (!f) return;
    setBusy("read");
    try {
      const parsed = await readBackupFile(f);
      if (parsed.kind !== "AKSOFTECH-SYSTEM-BACKUP" || !Array.isArray(parsed.schools)) throw new Error("This is not a system backup file. For one school, use that school's Backup tab.");
      const existing = (await ownerApi.listSchools()).data.data;
      setPlan(parsed.schools.map((s) => {
        const match = existing.find((x) => x.code === String(s.code).toUpperCase());
        return { code: s.code, name: s.name, schoolId: match?._id || null, backup: s.backup, state: match ? "ready" : "missing", note: match ? "" : "This school does not exist now — create it first, then restore" };
      }));
      setFile(parsed);
    } catch (x) { setErr(x.response ? msgOf(x, "Could not read the file") : x.message); } finally { setBusy(""); }
  };

  const setState = (code, state, note = "") => setPlan((p) => p.map((r) => (r.code === code ? { ...r, state, note } : r)));

  const restoreAll = async () => {
    setBusy("restore"); setErr(""); setOk("");
    let done = 0;
    let failed = 0;
    for (const row of plan) {
      if (!row.schoolId) continue;
      setState(row.code, "running");
      try {
        const r = await ownerApi.restoreSchool(row.schoolId, { backup: row.backup, overwrite, confirm });
        setState(row.code, "done", r.data.message);
        done += 1;
      } catch (e) { setState(row.code, "failed", msgOf(e, "Restore failed")); failed += 1; }
    }
    try {
      const pl = file.platform || {};
      await ownerApi.restorePlatform({ payments: pl.payments || [], announcements: pl.announcements || [], confirm });
    } catch (e) { setErr(`Platform records (payments, announcements): ${msgOf(e, "could not be restored")}`); }
    setOk(`${done} school(s) restored${failed ? `, ${failed} failed (see the list)` : ""}.`);
    setBusy("");
  };

  const ready = plan.filter((r) => r.schoolId).length;
  const color = { ready: "default", missing: "warning", running: "info", done: "success", failed: "error" };
  return (
    <>
      <Typography variant="h6" fontWeight={700} sx={{ mb: 2 }}>System backup</Typography>
      <Stack spacing={2}>
        {err && <Alert severity="error" onClose={() => setErr("")}>{err}</Alert>}
        {ok && <Alert severity="success" onClose={() => setOk("")}>{ok}</Alert>}

        <Paper variant="outlined" sx={{ p: 2 }}>
          <Typography fontWeight={700}>Back up everything</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
            One file with every school's data plus payments and announcements. To back up a single school, open it from the home list and use its Backup tab.
          </Typography>
          <Button variant="contained" startIcon={<CloudDownloadOutlinedIcon />} disabled={!!busy} onClick={download}>
            {busy === "download" ? "Preparing… this can take a while" : "Download system backup"}
          </Button>
          {busy === "download" && <LinearProgress sx={{ mt: 1.5 }} />}
        </Paper>

        <Paper variant="outlined" sx={{ p: 2 }}>
          <Typography fontWeight={700}>Restore from a system backup</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
            Each school in the file is restored into the school with the same code. Login accounts are not changed.
          </Typography>
          <Button component="label" variant="outlined" startIcon={<RestoreOutlinedIcon />} disabled={!!busy}>
            {busy === "read" ? "Reading file…" : "Choose system backup file"}
            <input hidden type="file" accept=".json,application/json" onChange={pick} />
          </Button>
          {busy === "read" && <LinearProgress sx={{ mt: 1.5 }} />}
          {file && (
            <Box sx={{ mt: 2 }}>
              <Alert severity="info" sx={{ mb: 1.5 }}>
                Made {new Date(file.createdAt).toLocaleString("en-IN")} · {plan.length} school(s) in the file · {ready} can be restored now.
              </Alert>
              <Stack spacing={0.75} sx={{ mb: 2 }}>
                {plan.map((r) => (
                  <Stack key={r.code} direction="row" spacing={1} alignItems="center">
                    <Typography variant="body2" sx={{ flexGrow: 1, minWidth: 0 }} noWrap>{r.name} ({r.code})</Typography>
                    <Chip size="small" color={color[r.state]} label={{ ready: "Ready", missing: "Not found", running: "Restoring…", done: "Restored", failed: "Failed" }[r.state]} title={r.note} />
                  </Stack>
                ))}
              </Stack>
              {plan.some((r) => r.note && r.state !== "ready") && (
                <Alert severity="warning" sx={{ mb: 1.5 }}>{plan.filter((r) => r.note && r.state !== "ready").map((r) => `${r.code}: ${r.note}`).join(" · ")}</Alert>
              )}
              <FormControlLabel
                sx={{ alignItems: "flex-start", mb: 1 }}
                control={<Checkbox size="small" checked={overwrite} onChange={(e) => setOverwrite(e.target.checked)} />}
                label={<Typography variant="body2">Repair mode: replace records that already exist with the backed-up version</Typography>}
              />
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} alignItems={{ sm: "center" }}>
                <TextField size="small" label="Type RESTORE to confirm" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
                <Button color="warning" variant="contained" disabled={confirm !== "RESTORE" || !!busy || ready === 0} onClick={restoreAll}>
                  {busy === "restore" ? "Restoring…" : `Restore ${ready} school(s)`}
                </Button>
              </Stack>
              {busy === "restore" && <LinearProgress sx={{ mt: 1.5 }} />}
            </Box>
          )}
        </Paper>
      </Stack>
    </>
  );
}
