import React from "react";
import { Box } from "@mui/material";

// Shown on newly released features. Remove the `isNew` flag (or let the date pass) to hide it.
const NEW_UNTIL = new Date("2027-02-28");
export const isStillNew = () => Date.now() < NEW_UNTIL.getTime();

/**
 * Small red ribbon that says NEW. Inline by default; with `corner` it sits
 * on the top-right edge of a relatively positioned parent.
 */
const NewBadge = ({ corner = false, sx }) => {
  if (!isStillNew()) return null;
  return (
    <Box
      component="span"
      aria-label="New feature"
      sx={{
        display: "inline-block",
        px: 0.75,
        py: "1px",
        fontSize: "0.58rem",
        fontWeight: 800,
        letterSpacing: "0.06em",
        lineHeight: 1.35,
        color: "#fff",
        background: "linear-gradient(180deg,#FF5A3C 0%,#D91E18 100%)",
        borderRadius: "3px 3px 8px 8px",
        boxShadow: "0 1px 3px rgba(217,30,24,0.45)",
        textTransform: "uppercase",
        pointerEvents: "none",
        ...(corner && { position: "absolute", top: -6, right: -10, zIndex: 1 }),
        ...sx,
      }}
    >
      New
    </Box>
  );
};

export default NewBadge;
