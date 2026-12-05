import { Box, Button, Paper, Typography } from "@mui/material";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";

export default function ResultClosedNotice({ onBack }) {
  return (
    <Box sx={{ display: "flex", justifyContent: "center", pt: { xs: 4, md: 8 }, px: 2 }}>
      <Paper variant="outlined" sx={{ maxWidth: 460, width: "100%", p: { xs: 3, md: 4 }, textAlign: "center" }}>
        <LockOutlinedIcon sx={{ fontSize: 40, color: "text.secondary", mb: 1 }} />
        <Typography variant="h6" sx={{ fontWeight: 700, mb: 1 }}>
          Result is closed
        </Typography>
        <Typography color="text.secondary" sx={{ mb: 3 }}>
          The Admin has closed the result for your class, so marks entry and result sheets are not available
          right now. Please contact the Admin to open it again.
        </Typography>
        <Button variant="contained" onClick={onBack}>
          Back to examinations
        </Button>
      </Paper>
    </Box>
  );
}
