export const TAG_COLORS = [
  "#b91c1c",
  "#b45309",
  "#0f766e",
  "#0369a1",
  "#6d28d9",
  "#be185d",
  "#475569",
] as const;

export type TagColor = (typeof TAG_COLORS)[number];

export type TagInput = {
  name: string;
  color: TagColor;
};
