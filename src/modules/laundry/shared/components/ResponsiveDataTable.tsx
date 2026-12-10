"use client";

import { useState, type ReactNode } from "react";
import Box from "@mui/material/Box";
import Pagination from "@mui/material/Pagination";
import Stack from "@mui/material/Stack";
import { DataGrid, type GridColDef, type GridValidRowModel } from "@mui/x-data-grid";
import { useResponsiveBreakpoint } from "../../hooks/useResponsiveBreakpoint";
import { LAUNDRY_DATA_GRID_SX } from "../../theme";
import { SectionCard } from "./SectionCard";
import { TableSkeleton } from "./TableSkeleton";

type ColumnVisibility = Record<string, boolean>;

export type ResponsiveColumnVisibility = {
  sm?: ColumnVisibility;
  md?: ColumnVisibility;
  lg?: ColumnVisibility;
};

type ResponsiveDataTableProps<R extends GridValidRowModel> = {
  rows: R[];
  columns: GridColDef<R>[];
  getRowId: (row: R) => string | number;
  loading?: boolean;
  emptyState: ReactNode;
  renderMobileCard: (row: R) => ReactNode;
  columnVisibility?: ResponsiveColumnVisibility;
  height?: number | string;
  autoHeight?: boolean;
  hideFooter?: boolean;
  pageSizeOptions?: number[];
  mobilePageSize?: number;
};

export function ResponsiveDataTable<R extends GridValidRowModel>({
  rows,
  columns,
  getRowId,
  loading = false,
  emptyState,
  renderMobileCard,
  columnVisibility,
  height,
  autoHeight = false,
  hideFooter = false,
  pageSizeOptions,
  mobilePageSize = 10,
}: ResponsiveDataTableProps<R>) {
  const { mounted, isPhone, isDesktop, isWide } = useResponsiveBreakpoint();
  const [mobilePage, setMobilePage] = useState(1);

  if (!mounted) {
    return <TableSkeleton rows={5} />;
  }

  if (isPhone) {
    const pageCount = Math.max(1, Math.ceil(rows.length / mobilePageSize));
    const currentPage = Math.min(mobilePage, pageCount);
    const start = (currentPage - 1) * mobilePageSize;
    const pageRows = rows.slice(start, start + mobilePageSize);

    return (
      <SectionCard sx={{ p: 0, overflow: "hidden" }}>
        <Box sx={{ p: 1.5 }}>
          {loading ? (
            <TableSkeleton rows={5} embedded />
          ) : rows.length === 0 ? (
            emptyState
          ) : (
            <Stack spacing={1.5}>
              {pageRows.map((row) => (
                <Box key={String(getRowId(row))}>{renderMobileCard(row)}</Box>
              ))}
              {pageCount > 1 ? (
                <Stack direction="row" sx={{ justifyContent: "center", pt: 1 }}>
                  <Pagination
                    page={currentPage}
                    count={pageCount}
                    size="small"
                    onChange={(_event, page) => setMobilePage(page)}
                  />
                </Stack>
              ) : null}
            </Stack>
          )}
        </Box>
      </SectionCard>
    );
  }

  // The permanent sidebar is visible from md upward, so use the compact column
  // set until lg. Expand again at lg and show everything at xl.
  const visibility = isWide
    ? (columnVisibility?.lg ?? {})
    : isDesktop
      ? (columnVisibility?.md ?? {})
      : (columnVisibility?.sm ?? {});

  const gridHeight = height ?? "clamp(360px, calc(100dvh - 320px), 640px)";

  return (
    <SectionCard sx={{ p: 0, overflow: "hidden" }}>
      <Box sx={{ width: "100%", height: autoHeight ? "auto" : gridHeight }}>
        <DataGrid
          rows={rows}
          columns={columns}
          getRowId={getRowId}
          loading={loading}
          autoHeight={autoHeight}
          hideFooter={hideFooter}
          pageSizeOptions={pageSizeOptions ?? [10, 25, 50]}
          initialState={{ pagination: { paginationModel: { pageSize: 10, page: 0 } } }}
          columnVisibilityModel={visibility}
          disableRowSelectionOnClick
          slots={{ noRowsOverlay: () => <>{emptyState}</> }}
          sx={LAUNDRY_DATA_GRID_SX}
        />
      </Box>
    </SectionCard>
  );
}
