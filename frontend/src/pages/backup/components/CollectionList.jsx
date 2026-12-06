import { Box, Stack, Typography } from "@mui/material";

const GROUP_ORDER = ["People", "School", "Attendance", "Exams", "Accounts", "System"];

// Shows exactly which data is in a backup (or about to be), grouped, with counts.
const CollectionList = ({ rows = [], note }) => {
  const groups = GROUP_ORDER.map((g) => ({ g, items: rows.filter((r) => r.group === g) })).filter((x) => x.items.length);
  return (
    <Stack spacing={1.5}>
      {groups.map(({ g, items }) => (
        <Box key={g}>
          <Typography variant="caption" fontWeight={700} color="text.secondary" sx={{ textTransform: "uppercase", letterSpacing: "0.06em", fontSize: "0.68rem" }}>
            {g}
          </Typography>
          <Box sx={{ mt: 0.5, border: "1px solid", borderColor: "divider", borderRadius: 2, overflow: "hidden" }}>
            {items.map((r, i) => (
              <Stack key={r.key} direction="row" justifyContent="space-between" alignItems="center" sx={{ px: 1.5, py: 0.75, borderTop: i ? "1px solid" : 0, borderColor: "divider" }}>
                <Typography variant="body2" sx={{ fontSize: "0.82rem" }}>
                  {r.label}
                  {r.restorable === false && (
                    <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 1 }}>
                      saved, not restored
                    </Typography>
                  )}
                </Typography>
                <Typography variant="body2" fontWeight={700} sx={{ fontSize: "0.82rem", color: r.count ? "text.primary" : "text.disabled" }}>
                  {r.count.toLocaleString()}
                </Typography>
              </Stack>
            ))}
          </Box>
        </Box>
      ))}
      {note && (
        <Typography variant="caption" color="text.secondary">
          {note}
        </Typography>
      )}
    </Stack>
  );
};

export default CollectionList;
