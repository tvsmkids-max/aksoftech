import { Chip } from "@mui/material";
import { examStatusView } from "./examStatusView";

export default function ExamStatusChip({ exam, ...props }) {
  const v = examStatusView(exam);
  return <Chip size="small" label={v.label} color={v.color} {...props} />;
}
