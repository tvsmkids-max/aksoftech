import React from "react";
import { Box, Typography, Button, Paper } from "@mui/material";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutline";

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(error, info) {
    console.error("ErrorBoundary:", error, info);
  }
  render() {
    if (this.state.hasError) {
      // Rendered outside the app theme, so the brand colours are set here.
      let dark = false;
      try {
        dark = localStorage.getItem("sams_theme_mode") === "dark";
      } catch {
        /* ignore */
      }
      return (
        <Box
          sx={{
            bgcolor: dark ? "#0C0C10" : "#F5F5F7",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            minHeight: "100vh",
            p: 3,
          }}
        >
          <Paper
            sx={{
              p: 6,
              maxWidth: 480,
              textAlign: "center",
              borderRadius: "22px",
              boxShadow: "0 8px 30px rgba(0,0,0,0.08)",
              bgcolor: dark ? "#1C1C21" : "#FFFFFF",
              color: dark ? "#F5F5F7" : "#1D1D1F",
            }}
          >
            <ErrorOutlineIcon
              sx={{ fontSize: 64, color: "error.main", mb: 2 }}
            />
            <Typography variant="h5" fontWeight={700} gutterBottom>
              Something went wrong
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 4 }}>
              Please refresh the page.
            </Typography>
            <Button
              variant="contained"
              size="large"
              sx={{
                borderRadius: 999,
                textTransform: "none",
                fontWeight: 600,
                bgcolor: dark ? "#9B85DE" : "#654EA3",
                "&:hover": { bgcolor: dark ? "#B3A0EA" : "#4B3880" },
              }}
              onClick={() => window.location.replace("/")}
            >
              Go to Home
            </Button>
          </Paper>
        </Box>
      );
    }
    return this.props.children;
  }
}

export default ErrorBoundary;
