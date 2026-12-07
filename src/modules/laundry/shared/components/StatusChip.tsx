import Chip from "@mui/material/Chip";
import { alpha } from "@mui/material/styles";

export type StatusTone = "neutral" | "primary" | "info" | "success" | "warning" | "error";

const TONE_COLOR: Record<StatusTone, string> = {
  neutral: "#64748b",
  primary: "#0f766e",
  info: "#0369a1",
  success: "#15803d",
  warning: "#b45309",
  error: "#b91c1c",
};

type StatusChipProps = {
  label: string;
  tone?: StatusTone;
  variant?: "filled" | "outlined";
};

export function StatusChip({ label, tone = "neutral", variant = "filled" }: StatusChipProps) {
  const color = TONE_COLOR[tone];

  return (
    <Chip
      size="small"
      variant={variant}
      label={label}
      sx={{
        fontWeight: 600,
        color,
        bgcolor: variant === "outlined" ? alpha(color, 0.06) : alpha(color, 0.12),
        borderColor: alpha(color, 0.4),
      }}
    />
  );
}
