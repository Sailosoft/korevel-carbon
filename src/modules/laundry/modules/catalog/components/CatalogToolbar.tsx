"use client";

import Button from "@mui/material/Button";
import FormControlLabel from "@mui/material/FormControlLabel";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import { SectionCard } from "../../../shared/components/SectionCard";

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
      <Stack
        direction={{ xs: "column", md: "row" }}
        spacing={1.5}
        sx={{ alignItems: { xs: "stretch", md: "center" } }}
      >
        <TextField
          size="small"
          label={searchLabel}
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          sx={{ minWidth: { xs: "100%", md: 280 }, flex: 1 }}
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
        <Button variant="contained" onClick={onAdd} sx={{ ml: { md: "auto" } }}>
          {addLabel}
        </Button>
      </Stack>
    </SectionCard>
  );
}
