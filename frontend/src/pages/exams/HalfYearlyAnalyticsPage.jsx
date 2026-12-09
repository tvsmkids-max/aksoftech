import { useEffect, useState } from "react";
import { Alert, Box, Button, CircularProgress, FormControl, InputLabel, MenuItem, Select, Stack } from "@mui/material";
import DownloadIcon from "@mui/icons-material/Download";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import RefreshIcon from "@mui/icons-material/Refresh";
import PageHeader from "../../components/common/PageHeader";
import examApi from "../../api/examApi";

const errText = (e) => e.response?.data?.message || "Could not build the dashboard.";

// Admin-only. The server builds the dashboard page from the live Half-Yearly
// results and attendance (read-only); this page just shows and saves it.
export default function HalfYearlyAnalyticsPage() {
  const [req, setReq] = useState({ examId: "", n: 0 });
  const [result, setResult] = useState({ key: "", data: null, error: "" });
  const key = `${req.examId}|${req.n}`;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await examApi.halfYearlyDashboard(req.examId ? { examId: req.examId } : {});
        if (!cancelled) setResult({ key, data: res.data.data, error: "" });
      } catch (e) {
        if (!cancelled) setResult({ key, data: null, error: errText(e) });
      }
    })();
    return () => { cancelled = true; };
  }, [req, key]);

  const loading = result.key !== key;
  const examId = result.data?.meta?.examId || req.examId;
  const load = (id) => setReq((r) => ({ examId: id, n: r.n + 1 }));
  const { data, error } = result;
  const blobUrl = () => URL.createObjectURL(new Blob([data.html], { type: "text/html" }));
  const download = () => {
    const a = document.createElement("a");
    a.href = blobUrl();
    a.download = data.filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const openTab = () => {
    const url = blobUrl();
    window.open(url, "_blank", "noopener");
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };

  return (
    <Box>
      <PageHeader title="Half-Yearly Analytics" subtitle="Academic performance dashboard built from the Half-Yearly exam results. Read-only." />
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} sx={{ mb: 2 }} alignItems={{ sm: "center" }}>
        {data?.exams?.length > 1 && (
          <FormControl size="small" sx={{ minWidth: 240 }}>
            <InputLabel>Examination</InputLabel>
            <Select label="Examination" value={examId} onChange={(e) => load(e.target.value)}>
              {data.exams.map((x) => <MenuItem key={x.id} value={x.id}>{x.name}</MenuItem>)}
            </Select>
          </FormControl>
        )}
        <Button startIcon={<RefreshIcon />} onClick={() => load(examId)} disabled={loading}>Refresh</Button>
        <Button variant="contained" startIcon={<DownloadIcon />} onClick={download} disabled={!data}>Download HTML</Button>
        <Button startIcon={<OpenInNewIcon />} onClick={openTab} disabled={!data}>Open full screen</Button>
      </Stack>
      {data?.meta?.unpublished > 0 && (
        <Alert severity="info" sx={{ mb: 2 }}>
          {data.meta.unpublished} student result(s) are calculated but not published yet; they are included here.
        </Alert>
      )}
      {error && <Alert severity="warning" sx={{ mb: 2 }}>{error}</Alert>}
      {loading && <Box sx={{ display: "grid", placeItems: "center", py: 8 }}><CircularProgress /></Box>}
      {data && !loading && (
        <Box
          component="iframe"
          title="Half-Yearly dashboard"
          srcDoc={data.html}
          sandbox="allow-scripts"
          sx={{ width: "100%", height: "calc(100dvh - 230px)", minHeight: 520, border: 1, borderColor: "divider", borderRadius: 2, bgcolor: "#fff" }}
        />
      )}
    </Box>
  );
}
