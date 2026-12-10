"use client";

import Box from "@mui/material/Box";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import { SectionCard } from "./SectionCard";

type TableSkeletonProps = {
  rows?: number;
  embedded?: boolean;
};

export function TableSkeleton({ rows = 5, embedded = false }: TableSkeletonProps) {
  const content = (
    <Stack spacing={1.5}>
      {Array.from({ length: rows }).map((_item, index) => (
        <Box
          key={index}
          sx={{
            border: "1px solid",
            borderColor: "divider",
            borderRadius: 2,
            p: 1.5,
          }}
        >
          <Skeleton variant="text" width="55%" height={24} />
          <Skeleton variant="text" width="35%" height={18} />
        </Box>
      ))}
    </Stack>
  );

  if (embedded) return content;

  return <SectionCard sx={{ p: 1.5 }}>{content}</SectionCard>;
}
