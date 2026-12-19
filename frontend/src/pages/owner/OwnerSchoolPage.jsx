import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Alert, Box, Button, Chip, LinearProgress, Stack, Tab, Tabs, Typography } from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import ownerApi from "../../api/ownerApi";
import SchoolOverviewTab from "./SchoolOverviewTab";
import SchoolUsersDialog from "./SchoolUsersDialog";
import SchoolPaymentsTab from "./SchoolPaymentsTab";
import SchoolBackupTab from "./SchoolBackupTab";
import { validityChip } from "./ownerFormat";

const TABS = [["overview", "Overview"], ["accounts", "Accounts"], ["payments", "Payments & validity"], ["backup", "Backup"]];

// Everything about one school, opened from its row on the Owner home.
export default function OwnerSchoolPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = TABS.some(([k]) => k === params.get("tab")) ? params.get("tab") : "overview";
  const [school, setSchool] = useState(null);
  const [sub, setSub] = useState(null);
  const [err, setErr] = useState("");

  const load = useCallback(() => {
    ownerApi.getSchool(id).then((r) => setSchool(r.data.data)).catch((e) => setErr(e.response?.status === 404 ? "School not found" : "Could not load this school"));
    ownerApi.getSubscription(id).then((r) => setSub(r.data.data)).catch(() => {});
  }, [id]);
  useEffect(load, [load]);

  if (err) return (<><Alert severity="error" sx={{ mb: 2 }}>{err}</Alert><Button startIcon={<ArrowBackIcon />} onClick={() => navigate("/owner/schools")}>All schools</Button></>);
  if (!school) return <LinearProgress />;
  const [vLabel, vColor] = validityChip(sub);

  return (
    <>
      <Button size="small" startIcon={<ArrowBackIcon />} onClick={() => navigate("/owner/schools")} sx={{ mb: 1, ml: -1 }}>All schools</Button>
      <Stack direction="row" alignItems="center" spacing={1.5} sx={{ mb: 1.5 }}>
        {school.logo && <Box component="img" src={school.logo} alt="" sx={{ width: 44, height: 44, objectFit: "contain", borderRadius: 1.5, border: 1, borderColor: "divider", bgcolor: "#fff", p: 0.25 }} />}
        <Box sx={{ minWidth: 0, flexGrow: 1 }}>
          <Typography variant="h6" fontWeight={800} noWrap>{school.name}</Typography>
          <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap>
            <Typography variant="caption" color="text.secondary">{school.code}</Typography>
            <Chip size="small" label={school.status} color={school.status === "active" ? "success" : school.status === "archived" ? "default" : "warning"} />
            {sub && <Chip size="small" variant="outlined" label={vLabel} color={vColor} />}
          </Stack>
        </Box>
      </Stack>
      <Tabs value={tab} onChange={(_, v) => setParams({ tab: v }, { replace: true })} variant="scrollable" scrollButtons="auto" sx={{ mb: 2, borderBottom: 1, borderColor: "divider" }}>
        {TABS.map(([k, label]) => <Tab key={k} value={k} label={label} sx={{ textTransform: "none", fontWeight: 600 }} />)}
      </Tabs>
      {tab === "overview" && <SchoolOverviewTab school={school} onChanged={load} />}
      {tab === "accounts" && <SchoolUsersDialog embedded school={school} />}
      {tab === "payments" && <SchoolPaymentsTab school={school} onValidityChanged={load} />}
      {tab === "backup" && <SchoolBackupTab school={school} />}
    </>
  );
}
