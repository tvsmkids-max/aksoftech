import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Alert, Box, Button, Chip, InputAdornment, LinearProgress, Paper, Stack, Table, TableBody, TableCell,
  TableHead, TableRow, TextField, Typography, useTheme,
} from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";
import AddIcon from "@mui/icons-material/Add";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import ownerApi from "../../api/ownerApi";
import SchoolFormDialog from "./SchoolFormDialog";
import { appleTokens } from "../../themes/appleTokens";
import { inr, validityChip } from "./ownerFormat";

function Stat({ label, value, hint, tone }) {
  const t = appleTokens(useTheme().palette.mode === "dark");
  return (
    <Paper variant="outlined" sx={{ p: 1.75, borderRadius: "14px", borderColor: t.line, flex: "1 1 150px", minWidth: 0 }}>
      <Typography variant="caption" color="text.secondary">{label}</Typography>
      <Typography variant="h5" fontWeight={800} sx={{ color: tone || "inherit", lineHeight: 1.2 }}>{value}</Typography>
      {hint && <Typography variant="caption" color="text.secondary">{hint}</Typography>}
    </Paper>
  );
}

// Owner home: only the schools. Everything for one school opens when its row is clicked.
export default function OwnerSchoolsPage() {
  const navigate = useNavigate();
  const [rows, setRows] = useState(null);
  const [stats, setStats] = useState(null);
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState("");
  const [adding, setAdding] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  const load = useCallback(() => {
    ownerApi.listSchools().then((r) => setRows(r.data.data)).catch(() => setMsg("Could not load schools"));
    ownerApi.stats().then((r) => setStats(r.data.data)).catch(() => setStats(null)); // numbers are a bonus, never block the list
  }, []);
  useEffect(load, [load]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (rows || []).filter(
      (s) => (showArchived || s.status !== "archived") && (!needle || s.name.toLowerCase().includes(needle) || s.code.toLowerCase().includes(needle)),
    );
  }, [rows, q, showArchived]);

  return (
    <>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 2 }}>
        <Typography variant="h6" fontWeight={700} sx={{ flexGrow: 1 }}>Schools</Typography>
        <Button variant="contained" size="small" startIcon={<AddIcon />} onClick={() => setAdding(true)}>Add school</Button>
      </Stack>

      {stats?.schools && (
        <Stack direction="row" useFlexGap flexWrap="wrap" spacing={1.25} sx={{ mb: 2.5 }}>
          <Stat label="Schools" value={stats.schools.active} hint={stats.schools.suspended ? `${stats.schools.suspended} suspended` : `${stats.schools.total} in total`} />
          <Stat label="Active students" value={stats.students.toLocaleString("en-IN")} hint={`${stats.users.toLocaleString("en-IN")} active logins`} />
          <Stat label="Validity" value={stats.validity.expiring + stats.validity.expired} tone={stats.validity.expired ? "#d32f2f" : stats.validity.expiring ? "#ed6c02" : undefined} hint={`${stats.validity.expiring} expiring soon · ${stats.validity.expired} expired`} />
          <Stat label="Received this month" value={inr(stats.revenue.thisMonth)} hint={`${inr(stats.revenue.total)} all time`} />
        </Stack>
      )}

      {msg && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setMsg("")}>{msg}</Alert>}

      <Stack direction="row" spacing={1} sx={{ mb: 1.5 }}>
        <TextField
          size="small"
          fullWidth
          placeholder="Search by school name or code"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          InputProps={{ startAdornment: (<InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment>) }}
        />
        <Button size="small" sx={{ whiteSpace: "nowrap" }} onClick={() => setShowArchived((v) => !v)}>{showArchived ? "Hide archived" : "Show archived"}</Button>
      </Stack>

      {!rows ? <LinearProgress /> : (
        <Paper variant="outlined" sx={{ overflowX: "auto" }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>School</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Validity</TableCell>
                <TableCell align="right" sx={{ display: { xs: "none", sm: "table-cell" } }}>Students</TableCell>
                <TableCell width={32} />
              </TableRow>
            </TableHead>
            <TableBody>
              {shown.map((s) => {
                const [vLabel, vColor] = validityChip(s.subscription);
                return (
                  <TableRow
                    key={s._id}
                    hover
                    tabIndex={0}
                    role="link"
                    aria-label={`Open ${s.name}`}
                    onClick={() => navigate(`/owner/schools/${s._id}`)}
                    onKeyDown={(e) => { if (e.key === "Enter") navigate(`/owner/schools/${s._id}`); }}
                    sx={{ cursor: "pointer" }}
                  >
                    <TableCell>
                      <Typography fontWeight={700} sx={{ lineHeight: 1.25 }}>{s.name}</Typography>
                      <Typography variant="caption" color="text.secondary">{s.code}{s.udiseCode ? ` · UDISE ${s.udiseCode}` : ""}</Typography>
                    </TableCell>
                    <TableCell><Chip size="small" label={s.status} color={s.status === "active" ? "success" : s.status === "archived" ? "default" : "warning"} /></TableCell>
                    <TableCell><Chip size="small" variant="outlined" label={vLabel} color={vColor} /></TableCell>
                    <TableCell align="right" sx={{ display: { xs: "none", sm: "table-cell" } }}>{stats ? (stats.perSchool[s._id]?.students ?? 0).toLocaleString("en-IN") : "—"}</TableCell>
                    <TableCell><ChevronRightIcon fontSize="small" sx={{ color: "text.secondary" }} /></TableCell>
                  </TableRow>
                );
              })}
              {shown.length === 0 && (
                <TableRow><TableCell colSpan={5}><Typography variant="body2" color="text.secondary">{rows.length ? "No school matches." : "No schools yet."}</Typography></TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </Paper>
      )}
      <Box sx={{ height: 8 }} />
      {adding && <SchoolFormDialog id={null} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); load(); }} />}
    </>
  );
}
