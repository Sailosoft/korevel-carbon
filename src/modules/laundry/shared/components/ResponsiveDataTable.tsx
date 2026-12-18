"use client";

import { useState, type ReactNode } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Pagination from "@mui/material/Pagination";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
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
  selectable?: boolean;
  selectedIds?: string[];
  onSelectionChange?: (ids: string[]) => void;
  bulkActions?: (ids: string[], clear: () => void) => ReactNode;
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
  selectable = false,
  selectedIds,
  onSelectionChange,
  bulkActions,
}: ResponsiveDataTableProps<R>) {
  const { mounted, isPhone, isDesktop, isWide } = useResponsiveBreakpoint();
  const [mobilePage, setMobilePage] = useState(1);
  const [internalSelected, setInternalSelected] = useState<string[]>([]);
  const selected = selectedIds ?? internalSelected;
  const setSelected = (ids: string[]) => {
    setInternalSelected(ids);
    onSelectionChange?.(ids);
  };
  const toggle = (id: string, checked: boolean) => {
    setSelected(checked ? Array.from(new Set([...selected, id])) : selected.filter((value) => value !== id));
  };
  const clear = () => setSelected([]);

  const selectionBar =
    selectable && selected.length > 0 ? (
      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={1}
        sx={{
          p: 1.25,
          px: 2,
          borderBottom: 1,
          borderColor: "divider",
          bgcolor: "action.hover",
          alignItems: { xs: "flex-start", sm: "center" },
          justifyContent: "space-between",
        }}
      >
        <Typography variant="body2" sx={{ fontWeight: 600 }}>{selected.length} selected</Typography>
        <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", rowGap: 1, alignItems: "center" }}>
          {bulkActions?.(selected, clear)}
          <Button size="small" color="inherit" onClick={clear}>Clear</Button>
        </Stack>
      </Stack>
    ) : null;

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
        {selectionBar}
        <Box sx={{ p: 1.5 }}>
          {loading ? (
            <TableSkeleton rows={5} embedded />
          ) : rows.length === 0 ? (
            emptyState
          ) : (
            <Stack spacing={1.5}>
              {selectable ? (
                <Stack direction="row" spacing={1} sx={{ alignItems: "center", px: 0.5 }}>
                  <Checkbox
                    size="small"
                    checked={pageRows.length > 0 && pageRows.every((row) => selected.includes(String(getRowId(row))))}
                    indeterminate={pageRows.some((row) => selected.includes(String(getRowId(row)))) && !pageRows.every((row) => selected.includes(String(getRowId(row))))}
                    onChange={(event) => {
                      const pageIds = pageRows.map((row) => String(getRowId(row)));
                      if (event.target.checked) setSelected(Array.from(new Set([...selected, ...pageIds])));
                      else setSelected(selected.filter((id) => !pageIds.includes(id)));
                    }}
                  />
                  <Typography variant="body2" color="text.secondary">Select page</Typography>
                </Stack>
              ) : null}
              {pageRows.map((row) => {
                const id = String(getRowId(row));
                return (
                  <Stack key={id} direction="row" spacing={1} sx={{ alignItems: "flex-start" }}>
                    {selectable ? (
                      <Checkbox
                        size="small"
                        checked={selected.includes(id)}
                        onChange={(event) => toggle(id, event.target.checked)}
                        sx={{ mt: 0.5 }}
                      />
                    ) : null}
                    <Box sx={{ flex: 1, minWidth: 0 }}>{renderMobileCard(row)}</Box>
                  </Stack>
                );
              })}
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
      {selectionBar}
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
          checkboxSelection={selectable}
          rowSelectionModel={selectable ? { type: "include", ids: new Set(selected) } : undefined}
          onRowSelectionModelChange={(model) => {
            if (selectable) setSelected(Array.from(model.ids).map(String));
          }}
          slots={{ noRowsOverlay: () => <>{emptyState}</> }}
          sx={LAUNDRY_DATA_GRID_SX}
        />
      </Box>
    </SectionCard>
  );
}
