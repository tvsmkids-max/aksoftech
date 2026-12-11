const headBg = (t) => (t.palette.mode === "dark" ? "#26262C" : "#EFEFF4");

/**
 * Bordered, shaded-header table look used for the exam data tables.
 * On phones the first column stays pinned while the rest scrolls sideways.
 */
export const gridTableSx = {
  // Rounded outer frame: separate borders so the corners can curve (collapsed borders stay square).
  border: "1px solid",
  borderColor: "divider",
  borderRadius: "14px",
  borderCollapse: "separate",
  borderSpacing: 0,
  overflow: "hidden",
  "& th, & td": { border: 0, borderRight: "1px solid", borderBottom: "1px solid", borderColor: "divider" },
  "& tr > :last-child": { borderRight: 0 },
  "& tbody tr:last-child > td, & tfoot tr:last-child > td": { borderBottom: 0 },
  "& thead th": { bgcolor: headBg, fontWeight: 700 },
  "@media (max-width:899.95px)": {
    "& tr > :first-of-type": {
      position: "sticky",
      left: 0,
      zIndex: 1,
      bgcolor: "background.paper",
    },
    "& thead tr > :first-of-type": { bgcolor: headBg, zIndex: 2 },
  },
};
