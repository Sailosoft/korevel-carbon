"use client";

import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import {
  DataGrid,
  GridActionsCellItem,
  type GridColDef,
} from "@mui/x-data-grid";
import type { Customer, CustomerContact } from "../../../db/types";
import { formatDate } from "../../../lib/format";
import { EmptyState } from "../../../shared/components/EmptyState";
import { SectionCard } from "../../../shared/components/SectionCard";
import { mainContactOf } from "../services/customerStats";

type CustomersTableProps = {
  rows: Customer[];
  contactsByCustomer: Map<string, CustomerContact[]>;
  loading: boolean;
  onEdit: (customer: Customer) => void;
  onDelete: (customer: Customer) => void;
};

function CustomersEmptyOverlay() {
  return (
    <EmptyState
      title="No customers match this search"
      description="Create a customer to start taking laundry orders."
    />
  );
}

export function CustomersTable({
  rows,
  contactsByCustomer,
  loading,
  onEdit,
  onDelete,
}: CustomersTableProps) {
  const columns: GridColDef<Customer>[] = [
    {
      field: "name",
      headerName: "Customer",
      flex: 1,
      minWidth: 220,
      renderCell: (params) => (
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          {params.row.name}
        </Typography>
      ),
    },
    {
      field: "mainContact",
      headerName: "Main contact",
      width: 190,
      valueGetter: (_value, row) => mainContactOf(contactsByCustomer.get(row.id))?.contactNumber ?? "",
      renderCell: (params) => {
        const main = mainContactOf(contactsByCustomer.get(params.row.id));
        if (!main) {
          return (
            <Typography variant="body2" color="text.secondary">
              No contacts
            </Typography>
          );
        }
        return <Typography variant="body2">{main.contactNumber}</Typography>;
      },
    },
    {
      field: "contactCount",
      headerName: "Contacts",
      width: 110,
      align: "right",
      headerAlign: "right",
      valueGetter: (_value, row) => contactsByCustomer.get(row.id)?.length ?? 0,
    },
    {
      field: "createdAt",
      headerName: "Added",
      width: 140,
      valueFormatter: (value) => formatDate(value ? String(value) : null),
    },
    {
      field: "actions",
      headerName: "",
      type: "actions",
      width: 130,
      getActions: (params) => [
        <GridActionsCellItem
          key="edit"
          label="Edit"
          icon={
            <Typography variant="caption" sx={{ fontWeight: 700, color: "primary.main" }}>
              Edit
            </Typography>
          }
          onClick={() => onEdit(params.row)}
        />,
        <GridActionsCellItem
          key="delete"
          label="Delete"
          icon={
            <Typography variant="caption" sx={{ fontWeight: 700, color: "error.main" }}>
              Delete
            </Typography>
          }
          onClick={() => onDelete(params.row)}
        />,
      ],
    },
  ];

  return (
    <SectionCard sx={{ p: 0, overflow: "hidden" }}>
      <Box sx={{ height: 600, width: "100%" }}>
        <DataGrid
          rows={rows}
          columns={columns}
          loading={loading}
          pageSizeOptions={[10, 25, 50]}
          initialState={{ pagination: { paginationModel: { pageSize: 10, page: 0 } } }}
          disableRowSelectionOnClick
          slots={{ noRowsOverlay: CustomersEmptyOverlay }}
          sx={{
            border: 0,
            bgcolor: "transparent",
            "& .MuiDataGrid-cell:focus, & .MuiDataGrid-cell:focus-within": { outline: "none" },
          }}
        />
      </Box>
    </SectionCard>
  );
}
