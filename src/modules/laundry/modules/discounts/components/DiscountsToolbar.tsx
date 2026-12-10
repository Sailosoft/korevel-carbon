"use client";

import Button from "@mui/material/Button";
import FormControlLabel from "@mui/material/FormControlLabel";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import { SectionCard } from "../../../shared/components/SectionCard";
import { ToolbarStack } from "../../../shared/components/ToolbarStack";

type DiscountsToolbarProps = {
  search: string;
  activeOnly: boolean;
  onSearchChange: (value: string) => void;
  onActiveOnlyChange: (value: boolean) => void;
  onAdd: () => void;
};

export function DiscountsToolbar({
  search,
  activeOnly,
  onSearchChange,
  onActiveOnlyChange,
  onAdd,
}: DiscountsToolbarProps) {
  return (
    <SectionCard sx={{ p: 2 }}>
      <ToolbarStack>
        <TextField
          size="small"
          label="Search discounts"
          placeholder="Code or name"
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
          Create discount
        </Button>
      </ToolbarStack>
    </SectionCard>
  );
}
