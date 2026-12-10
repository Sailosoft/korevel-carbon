"use client";

import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import {
  DATE_PRESET_OPTIONS,
  type DatePreset,
  type DateRangeValue,
} from "../../lib/dateRange";

type DateRangeFieldProps = {
  value: DateRangeValue;
  onChange: (value: DateRangeValue) => void;
};

export function DateRangeField({ value, onChange }: DateRangeFieldProps) {
  return (
    <Stack spacing={1}>
      <Typography variant="caption" color="text.secondary">
        Order date
      </Typography>
      <ToggleButtonGroup
        exclusive
        size="small"
        value={value.preset}
        onChange={(_event, next: DatePreset | null) => {
          if (next !== null) onChange({ ...value, preset: next });
        }}
        sx={{ flexWrap: "wrap", gap: 1 }}
      >
        {DATE_PRESET_OPTIONS.map((option) => (
          <ToggleButton
            key={option.value}
            value={option.value}
            sx={{ px: 1.25, py: 0.5, textTransform: "none" }}
          >
            {option.label}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      {value.preset === "custom" ? (
        <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
          <TextField
            type="date"
            label="From"
            size="small"
            value={value.from ?? ""}
            onChange={(event) =>
              onChange({ ...value, from: event.target.value === "" ? null : event.target.value })
            }
            slotProps={{ inputLabel: { shrink: true } }}
            fullWidth
          />
          <TextField
            type="date"
            label="To"
            size="small"
            value={value.to ?? ""}
            onChange={(event) =>
              onChange({ ...value, to: event.target.value === "" ? null : event.target.value })
            }
            slotProps={{ inputLabel: { shrink: true } }}
            fullWidth
          />
        </Stack>
      ) : null}
    </Stack>
  );
}
