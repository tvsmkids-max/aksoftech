import { Button, Tooltip, Typography, useMediaQuery, useTheme, CircularProgress, Stack } from "@mui/material";
import PageHeader from "../../../components/common/PageHeader";
import AddIcon from "@mui/icons-material/Add";
import FileDownloadOutlinedIcon from "@mui/icons-material/FileDownloadOutlined";
import CheckBoxOutlinedIcon from "@mui/icons-material/CheckBoxOutlined";

const StudentHeader = ({
  total,
  isAdmin = false,
  selectionMode = false,
  exporting = false,
  exportDisabled = false,
  onAdd,
  onExport,
  onSelectMode,
}) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));

  const actions = (
        <Stack
          direction="row"
          spacing={1}
          alignItems="center"
          sx={{ flexWrap: "wrap", gap: 1 }}
        >
          {/* Bulk Select Toggle */}
          {isAdmin && !selectionMode && (
            <Tooltip title="Select multiple students">
              <Button
                variant="outlined"
                size={isMobile ? "small" : "medium"}
                startIcon={
                  !isMobile && <CheckBoxOutlinedIcon sx={{ fontSize: 18 }} />
                }
                onClick={onSelectMode}
                sx={{
                                    textTransform: "none",
                  px: { xs: 1.5, sm: 2 },
                  minWidth: { xs: 40, sm: "auto" },
                }}
              >
                {isMobile ? (
                  <CheckBoxOutlinedIcon sx={{ fontSize: 18 }} />
                ) : (
                  "Select"
                )}
              </Button>
            </Tooltip>
          )}

          {/* Teachers download a PDF of their class; Excel import/export for admins lives in Settings */}
          {!isAdmin && (
            <Tooltip title={exportDisabled ? "No data to export" : "Download PDF"}>
              <span>
                <Button
                  variant="outlined"
                  size={isMobile ? "small" : "medium"}
                  startIcon={!isMobile && (exporting ? <CircularProgress size={14} /> : <FileDownloadOutlinedIcon sx={{ fontSize: 18 }} />)}
                  onClick={onExport}
                  disabled={exporting || exportDisabled}
                  sx={{ textTransform: "none", px: { xs: 1.5, sm: 2 }, minWidth: { xs: 40, sm: "auto" } }}
                >
                  {isMobile ? (exporting ? <CircularProgress size={16} /> : <FileDownloadOutlinedIcon sx={{ fontSize: 18 }} />) : exporting ? "Exporting..." : "PDF"}
                </Button>
              </span>
            </Tooltip>
          )}

          {/* Add Student (primary CTA) */}
          <Button
            variant="contained"
            size={isMobile ? "small" : "medium"}
            startIcon={<AddIcon sx={{ fontSize: 18 }} />}
            onClick={onAdd}
          >
            {isMobile ? "Add" : "Add Student"}
          </Button>
        </Stack>
  );

  if (isMobile) {
    return (
      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1.5 }}>
        <Stack direction="row" alignItems="baseline" spacing={1}>
          <Typography sx={{ fontSize: "1.45rem", fontWeight: 800, letterSpacing: "-0.02em" }}>Students</Typography>
          {total !== undefined && (
            <Typography variant="body2" color="text.secondary" fontWeight={600}>{total}</Typography>
          )}
        </Stack>
        {actions}
      </Stack>
    );
  }

  return (
    <PageHeader
      title="Students"
      count={total}
      breadcrumbs={[{ label: "Dashboard", path: "/dashboard" }, { label: "Students" }]}
      action={actions}
    />
  );
};

export default StudentHeader;
