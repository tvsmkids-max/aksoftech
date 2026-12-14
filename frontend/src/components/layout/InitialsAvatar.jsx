import { Avatar } from "@mui/material";

const COLORS = ["#0A84FF", "#AF52DE", "#34C759", "#FF9F0A", "#FF453A", "#5E5CE6"];

const hash = (s) => [...String(s || "")].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

export const initialsOf = (name) =>
  String(name || "?").trim().split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";

// Coloured circle with initials; the colour is stable for a given name.
const InitialsAvatar = ({ name, size = 28, ring = false, sx }) => (
  <Avatar
    sx={{
      width: size,
      height: size,
      fontSize: size * 0.4,
      fontWeight: 700,
      color: "#fff",
      bgcolor: COLORS[hash(name) % COLORS.length],
      boxShadow: ring ? "0 0 0 2px currentColor" : "none",
      ...sx,
    }}
  >
    {initialsOf(name)}
  </Avatar>
);

export default InitialsAvatar;
