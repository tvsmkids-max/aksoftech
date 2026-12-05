import { useSearchParams } from "react-router-dom";
import { Box, Tab, Tabs } from "@mui/material";
import PageHeader from "../../components/common/PageHeader";
import ReportCardsPanel from "./ReportCardsPanel";
import ExamReportsPage from "./ExamReportsPage";

const TABS = [
  { key: "cards", label: "Report & Result Cards" },
  { key: "reports", label: "Exam Reports" },
];

export default function ExamResultsHubPage() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.some((t) => t.key === params.get("tab")) ? params.get("tab") : "cards";
  return (
    <Box>
      <PageHeader title="Results & Reports" subtitle="Print report / result cards and run examination reports. Results are published from Marks Monitoring." />
      <Tabs value={tab} onChange={(_, v) => setParams({ tab: v }, { replace: true })} variant="scrollable" scrollButtons="auto" sx={{ mb: 2, borderBottom: 1, borderColor: "divider" }}>
        {TABS.map((t) => (
          <Tab key={t.key} value={t.key} label={t.label} />
        ))}
      </Tabs>
      {tab === "cards" && <ReportCardsPanel mode="admin" />}
      {tab === "reports" && <ExamReportsPage embedded />}
    </Box>
  );
}
