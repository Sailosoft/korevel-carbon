"use client";

import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";
import type { Customer, CustomerAddress, CustomerContact } from "../../../db/types";
import { formatDate } from "../../../lib/format";
import { ClickableCell } from "../../../shared/components/ClickableCell";
import { EmptyState } from "../../../shared/components/EmptyState";
import { buildGridAction } from "../../../shared/components/gridActions";
import { SectionCard } from "../../../shared/components/SectionCard";
import { addressLabel, mainContactOf, primaryAddressOf } from "../services/customerStats";

type CustomersTableProps = {
  rows: Customer[];
  contactsByCustomer: Map<string, CustomerContact[]>;
  addressesByCustomer: Map<string, CustomerAddress[]>;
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
  addressesByCustomer,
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
        <ClickableCell onClick={() => onEdit(params.row)} title="Open customer">
          {params.row.name}
        </ClickableCell>
      ),
    },
    {
      field: "mainContact",
      headerName: "Main contact",
      width: 180,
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
      field: "primaryAddress",
      headerName: "Primary address",
      flex: 1,
      minWidth: 220,
      valueGetter: (_value, row) => {
        const address = primaryAddressOf(addressesByCustomer.get(row.id));
        return address ? addressLabel(address) : "";
      },
      renderCell: (params) => {
        const address = primaryAddressOf(addressesByCustomer.get(params.row.id));
        if (!address) {
          return (
            <Typography variant="body2" color="text.secondary">
              No address
            </Typography>
          );
        }
        return (
          <Stack spacing={0} sx={{ justifyContent: "center", height: "100%", minWidth: 0 }}>
            <Typography variant="body2" noWrap>
              {addressLabel(address)}
            </Typography>
            <Typography variant="caption" color="text.secondary" noWrap>
              {address.label}
            </Typography>
          </Stack>
        );
      },
    },
    {
      field: "contactCount",
      headerName: "Contacts",
      width: 100,
      align: "right",
      headerAlign: "right",
      valueGetter: (_value, row) => contactsByCustomer.get(row.id)?.length ?? 0,
    },
    {
      field: "addressCount",
      headerName: "Addresses",
      width: 110,
      align: "right",
      headerAlign: "right",
      valueGetter: (_value, row) => addressesByCustomer.get(row.id)?.length ?? 0,
    },
    {
      field: "createdAt",
      headerName: "Added",
      width: 130,
      valueFormatter: (value) => formatDate(value ? String(value) : null),
    },
    {
      field: "actions",
      headerName: "",
      type: "actions",
      width: 100,
      align: "center",
      headerAlign: "center",
      getActions: (params) => [
        buildGridAction({
          key: "edit",
          label: "Edit",
          icon: EditOutlinedIcon,
          color: "primary.main",
          onClick: () => onEdit(params.row),
        }),
        buildGridAction({
          key: "delete",
          label: "Archive",
          icon: DeleteOutlineIcon,
          color: "error.main",
          onClick: () => onDelete(params.row),
        }),
      ],
    },
  ];

  return (
    <SectionCard sx={{ p: 0, overflow: "hidden" }}>
      <Box sx={{ height: 620, width: "100%" }}>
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
