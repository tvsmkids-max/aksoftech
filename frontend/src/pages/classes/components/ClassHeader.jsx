import { Box, Button, Stack, Typography, useMediaQuery, useTheme } from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import PageHeader from "../../../components/common/PageHeader";

const ClassHeader = ({ total, isAdmin, onAdd }) => {
  const isMobile = useMediaQuery(useTheme().breakpoints.down("md"));
  if (isMobile) {
    return (
      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1.5 }}>
        <Stack direction="row" alignItems="baseline" spacing={1}>
          <Typography sx={{ fontSize: "1.45rem", fontWeight: 800, letterSpacing: "-0.02em" }}>Classes</Typography>
          <Typography variant="body2" color="text.secondary" fontWeight={600}>{total}</Typography>
        </Stack>
        {isAdmin && (
          <Box>
            <Button variant="contained" size="small" startIcon={<AddIcon sx={{ fontSize: 18 }} />} onClick={onAdd}>Add</Button>
          </Box>
        )}
      </Stack>
    );
  }
  return (
    <PageHeader
      title="Classes"
      count={total}
      subtitle="Manage classes, sections, and teacher assignments"
      breadcrumbs={[{ label: "Dashboard", path: "/dashboard" }, { label: "Classes" }]}
      onAction={isAdmin ? onAdd : undefined}
      actionLabel="Add Class"
    />
  );
};

export default ClassHeader;
