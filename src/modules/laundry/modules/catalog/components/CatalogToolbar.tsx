"use client";

import Button from "@mui/material/Button";
import FormControlLabel from "@mui/material/FormControlLabel";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import { SectionCard } from "../../../shared/components/SectionCard";
import { ToolbarStack } from "../../../shared/components/ToolbarStack";

type CatalogToolbarProps = {
  search: string;
  activeOnly: boolean;
  addLabel: string;
  searchLabel: string;
  onSearchChange: (value: string) => void;
  onActiveOnlyChange: (value: boolean) => void;
  onAdd: () => void;
};

export function CatalogToolbar({
  search,
  activeOnly,
  addLabel,
  searchLabel,
  onSearchChange,
  onActiveOnlyChange,
  onAdd,
}: CatalogToolbarProps) {
  return (
    <SectionCard sx={{ p: 2 }}>
      <ToolbarStack>
        <TextField
          size="small"
          label={searchLabel}
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          sx={{ flex: 1, minWidth: { xs: 0, md: 260 } }}
        />
        <FormControlLabel
          control={
            <Switch
              checked={activeOnly}
              onChange={(event) => onActiveOnlyChange(event.target.checked)}
            />
          }
          label="Active only"
        />
        <Button variant="contained" onClick={onAdd} sx={{ ml: { sm: "auto" } }}>
          {addLabel}
        </Button>
      </ToolbarStack>
    </SectionCard>
  );
}
