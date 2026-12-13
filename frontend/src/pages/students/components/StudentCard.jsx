import { useState } from "react";
import {
  Card,
  Box,
  Typography,
  Stack,
  IconButton,
  Menu,
  MenuItem,
  ListItemIcon,
  ListItemText,
  Divider,
  Checkbox,
} from "@mui/material";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import EventNoteOutlinedIcon from "@mui/icons-material/EventNoteOutlined";
import SwapHorizOutlinedIcon from "@mui/icons-material/SwapHorizOutlined";
import DeleteOutlineOutlinedIcon from "@mui/icons-material/DeleteOutlineOutlined";
import PauseCircleOutlineIcon from "@mui/icons-material/PauseCircleOutline";
import PlayCircleOutlineIcon from "@mui/icons-material/PlayCircleOutline";
import { formatMobile, formatClassLabel } from "../../../utils/formatters";
import StatusChip from "../../../components/common/StatusChip";
import useThemeMode from "../../../hooks/useThemeMode";
import { alpha } from "@mui/material/styles";

const StudentCard = ({
  student,
  serialNumber, // ✅ Dynamic S. No received from parent mapping context
  isSelected = false,
  selectionMode = false,
  isAdmin = false,
  onView,
  onEdit,
  onStatus,
  onQuickToggleStatus,
  onDelete,
  onAttendance,
  onToggleSelect,
  onCardClick,
}) => {
  const { isDark } = useThemeMode();
  const [menuAnchor, setMenuAnchor] = useState(null);
  const menuOpen = Boolean(menuAnchor);

  const handleMenuOpen = (e) => {
    e.stopPropagation();
    setMenuAnchor(e.currentTarget);
  };
  const handleMenuClose = (e) => {
    e?.stopPropagation();
    setMenuAnchor(null);
  };

  const handleAction = (action, e) => {
    e?.stopPropagation();
    handleMenuClose();
    action?.(student);
  };

  const canQuickToggle =
    student.status === "Active" || student.status === "Inactive";
  const nextStatus = student.status === "Active" ? "Inactive" : "Active";
  const toggleLabel = `Mark ${nextStatus}`;
  const ToggleIcon =
    student.status === "Active"
      ? PauseCircleOutlineIcon
      : PlayCircleOutlineIcon;
  const toggleColor = student.status === "Active" ? "warning" : "success";

  return (
    <Card
      onClick={() => onCardClick?.(student)}
      sx={{
        borderRadius: 0,
        boxShadow: "none",
        cursor: "pointer",
        transition: "background-color 0.15s ease",
        border: 0,
        borderBottom: "1px solid",
        borderColor: "divider",
        bgcolor: isSelected
          ? isDark
            ? alpha("#654EA3", 0.12)
            : alpha("#654EA3", 0.04)
          : "background.paper",
        overflow: "hidden",
        "&:active": { bgcolor: "action.hover" },
      }}
    >
      <Box sx={{ px: 1.5, py: 1.1 }}>
        <Stack direction="row" alignItems="center" spacing={1.25}>
          {isAdmin && selectionMode && (
            <Checkbox
              checked={isSelected}
              size="small"
              onClick={(e) => e.stopPropagation()}
              onChange={() => onToggleSelect?.(student._id)}
              sx={{ p: 0.5 }}
            />
          )}

          <Box
            sx={{
              width: 38,
              height: 38,
              borderRadius: "12px",
              bgcolor: isDark ? alpha("#9B85DE", 0.18) : "#EFEAF8",
              color: isDark ? "#C4B5F0" : "#654EA3",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontWeight: 800,
              fontSize: "0.8rem",
              flexShrink: 0,
            }}
          >
            {String(serialNumber).padStart(2, "0")}
          </Box>

          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography noWrap sx={{ fontSize: "0.88rem", fontWeight: 700, textTransform: "uppercase", lineHeight: 1.25 }}>
              {student.name}
            </Typography>
            <Typography noWrap variant="caption" color="text.secondary" sx={{ display: "block", fontSize: "0.72rem" }}>
              #{student.scholarNumber} · {formatClassLabel(student.class)}
              {student.fatherName ? ` · ${student.fatherName}` : ""}
            </Typography>
            {student.mobile && student.mobile !== "0000000000" && (
              <Typography noWrap variant="caption" sx={{ display: "block", fontSize: "0.72rem", fontFamily: "monospace", color: "text.secondary" }}>
                {formatMobile(student.mobile)}
              </Typography>
            )}
          </Box>

          <StatusChip status={student.status} size="small" />

          <IconButton
            size="small"
            aria-label="More actions"
            onClick={handleMenuOpen}
            sx={{ width: 30, height: 30, color: "text.secondary", flexShrink: 0 }}
          >
            <MoreVertIcon sx={{ fontSize: 18 }} />
          </IconButton>
        </Stack>
      </Box>

      {/* ─── 3-DOT MENU ─── */}
      <Menu
        anchorEl={menuAnchor}
        open={menuOpen}
        onClose={handleMenuClose}
        onClick={(e) => e.stopPropagation()}
        transformOrigin={{ horizontal: "right", vertical: "top" }}
        anchorOrigin={{ horizontal: "right", vertical: "bottom" }}
        PaperProps={{
          elevation: 0,
          sx: {
            mt: 0.5,
            minWidth: 200,
            borderRadius: 2,
            border: "1px solid",
            borderColor: "divider",
            boxShadow: "0 8px 24px rgba(0,0,0,0.12)",
          },
        }}
      >
        <MenuItem
          onClick={(e) => handleAction(onView, e)}
          sx={{ py: 1, fontSize: "0.85rem" }}
        >
          <ListItemIcon>
            <VisibilityOutlinedIcon fontSize="small" color="info" />
          </ListItemIcon>
          <ListItemText
            primary="View Details"
            primaryTypographyProps={{ fontWeight: 600, fontSize: "0.85rem" }}
          />
        </MenuItem>

        <MenuItem
          onClick={(e) => handleAction(onEdit, e)}
          sx={{ py: 1, fontSize: "0.85rem" }}
        >
          <ListItemIcon>
            <EditOutlinedIcon fontSize="small" color="primary" />
          </ListItemIcon>
          <ListItemText
            primary="Edit Details"
            primaryTypographyProps={{ fontWeight: 600, fontSize: "0.85rem" }}
          />
        </MenuItem>

        <MenuItem
          onClick={(e) => handleAction(onAttendance, e)}
          sx={{ py: 1, fontSize: "0.85rem" }}
        >
          <ListItemIcon>
            <EventNoteOutlinedIcon fontSize="small" color="success" />
          </ListItemIcon>
          <ListItemText
            primary="View Attendance"
            primaryTypographyProps={{ fontWeight: 600, fontSize: "0.85rem" }}
          />
        </MenuItem>

        {(canQuickToggle || isAdmin) && <Divider sx={{ my: 0.5 }} />}

        {canQuickToggle && (
          <MenuItem
            onClick={(e) => handleAction(onQuickToggleStatus, e)}
            sx={{ py: 1, fontSize: "0.85rem" }}
          >
            <ListItemIcon>
              <ToggleIcon fontSize="small" color={toggleColor} />
            </ListItemIcon>
            <ListItemText
              primary={toggleLabel}
              primaryTypographyProps={{
                fontWeight: 600,
                fontSize: "0.85rem",
              }}
            />
          </MenuItem>
        )}

        {isAdmin && (
          <MenuItem
            onClick={(e) => handleAction(onStatus, e)}
            sx={{ py: 1, fontSize: "0.85rem" }}
          >
            <ListItemIcon>
              <SwapHorizOutlinedIcon fontSize="small" color="warning" />
            </ListItemIcon>
            <ListItemText
              primary="Change Status"
              primaryTypographyProps={{
                fontWeight: 600,
                fontSize: "0.85rem",
              }}
            />
          </MenuItem>
        )}

        {isAdmin && [
          <Divider key="divider2" sx={{ my: 0.5 }} />,
          <MenuItem
            key="delete"
            onClick={(e) => handleAction(onDelete, e)}
            sx={{
              py: 1,
              fontSize: "0.85rem",
              color: "error.main",
              "&:hover": { bgcolor: "error.50" },
            }}
          >
            <ListItemIcon>
              <DeleteOutlineOutlinedIcon fontSize="small" color="error" />
            </ListItemIcon>
            <ListItemText
              primary="Delete"
              primaryTypographyProps={{
                fontWeight: 700,
                fontSize: "0.85rem",
                color: "error.main",
              }}
            />
          </MenuItem>,
        ]}
      </Menu>
    </Card>
  );
};

export default StudentCard;
