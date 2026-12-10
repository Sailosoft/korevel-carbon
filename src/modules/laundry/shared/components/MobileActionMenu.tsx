"use client";

import { useState } from "react";
import type { SvgIconComponent } from "@mui/icons-material";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import IconButton from "@mui/material/IconButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";

export type MobileAction = {
  key: string;
  label: string;
  icon: SvgIconComponent;
  onClick: () => void;
  color?: string;
  disabled?: boolean;
};

type MobileActionMenuProps = {
  actions: MobileAction[];
  label?: string;
};

export function MobileActionMenu({ actions, label = "Record actions" }: MobileActionMenuProps) {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);

  if (actions.length === 0) return null;

  return (
    <>
      <IconButton
        aria-label={label}
        size="small"
        onClick={(event) => setAnchorEl(event.currentTarget)}
      >
        <MoreVertIcon fontSize="small" />
      </IconButton>
      <Menu
        anchorEl={anchorEl}
        open={anchorEl !== null}
        onClose={() => setAnchorEl(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
      >
        {actions.map((action) => {
          const Icon = action.icon;
          return (
            <MenuItem
              key={action.key}
              disabled={action.disabled}
              onClick={() => {
                setAnchorEl(null);
                action.onClick();
              }}
            >
              <ListItemIcon>
                <Icon fontSize="small" sx={{ color: action.color ?? "text.secondary" }} />
              </ListItemIcon>
              <ListItemText>{action.label}</ListItemText>
            </MenuItem>
          );
        })}
      </Menu>
    </>
  );
}
