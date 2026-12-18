"use client";

import type { ReactNode } from "react";
import type { Route } from "next";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import type { GridColDef } from "@mui/x-data-grid";
import type { Customer, CustomerAddress, CustomerContact } from "../../../db/types";
import { formatDate } from "../../../lib/format";
import { ClickableCell } from "../../../shared/components/ClickableCell";
import { EmptyState } from "../../../shared/components/EmptyState";
import { buildGridAction } from "../../../shared/components/gridActions";
import {
  MobileField,
  MobileRecordCard,
} from "../../../shared/components/MobileRecordCard";
import type { MobileAction } from "../../../shared/components/MobileActionMenu";
import {
  ResponsiveDataTable,
  type ResponsiveColumnVisibility,
} from "../../../shared/components/ResponsiveDataTable";
import { addressLabel, mainContactOf, primaryAddressOf } from "../services/customerStats";

type CustomersTableProps = {
  rows: Customer[];
  contactsByCustomer: Map<string, CustomerContact[]>;
  addressesByCustomer: Map<string, CustomerAddress[]>;
  loading: boolean;
  onOpen: (customer: Customer) => void;
  onEdit: (customer: Customer) => void;
  onDelete: (customer: Customer) => void;
  selectable?: boolean;
  selectedIds?: string[];
  onSelectionChange?: (ids: string[]) => void;
  bulkActions?: (ids: string[], clear: () => void) => ReactNode;
};

function CustomersEmptyState() {
  return (
    <EmptyState
      title="No customers match this search"
      description="Create a customer to start taking laundry orders."
    />
  );
}

const COLUMN_VISIBILITY: ResponsiveColumnVisibility = {
  sm: {
    primaryAddress: false,
    contactCount: false,
    addressCount: false,
    createdAt: false,
  },
  md: { contactCount: false, addressCount: false, createdAt: false },
};

export function CustomersTable({
  rows,
  contactsByCustomer,
  addressesByCustomer,
  loading,
  onOpen,
  onEdit,
  onDelete,
  selectable,
  selectedIds,
  onSelectionChange,
  bulkActions,
}: CustomersTableProps) {
  const columns: GridColDef<Customer>[] = [
    {
      field: "name",
      headerName: "Customer",
      flex: 1,
      minWidth: 180,
      renderCell: (params) => (
        <ClickableCell
          href={`/modules/laundry/customers/${params.row.id}` as Route}
          title="Open customer"
        >
          {params.row.name}
        </ClickableCell>
      ),
    },
    {
      field: "email",
      headerName: "Email",
      width: 190,
      valueGetter: (_value, row) => row.email ?? "",
      renderCell: (params) => (
        <Typography variant="body2" color={params.row.email ? "text.primary" : "text.secondary"} noWrap>
          {params.row.email || "—"}
        </Typography>
      ),
    },
    {
      field: "mainContact",
      headerName: "Main contact",
      width: 150,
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
      minWidth: 180,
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
      width: 100,
      align: "right",
      headerAlign: "right",
      valueGetter: (_value, row) => addressesByCustomer.get(row.id)?.length ?? 0,
    },
    {
      field: "createdAt",
      headerName: "Added",
      width: 115,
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

  const mobileActions = (customer: Customer): MobileAction[] => [
    {
      key: "edit",
      label: "Edit customer",
      icon: EditOutlinedIcon,
      color: "primary.main",
      onClick: () => onEdit(customer),
    },
    {
      key: "delete",
      label: "Archive customer",
      icon: DeleteOutlineIcon,
      color: "error.main",
      onClick: () => onDelete(customer),
    },
  ];

  return (
    <ResponsiveDataTable
      rows={rows}
      columns={columns}
      getRowId={(row) => row.id}
      loading={loading}
      emptyState={<CustomersEmptyState />}
      columnVisibility={COLUMN_VISIBILITY}
      height="clamp(360px, calc(100dvh - 320px), 620px)"
      selectable={selectable}
      selectedIds={selectedIds}
      onSelectionChange={onSelectionChange}
      bulkActions={bulkActions}
      renderMobileCard={(customer) => {
        const main = mainContactOf(contactsByCustomer.get(customer.id));
        const address = primaryAddressOf(addressesByCustomer.get(customer.id));
        return (
          <MobileRecordCard
            primary={customer.name}
            secondary={main?.contactNumber ?? "No contact number"}
            onOpen={() => onOpen(customer)}
            actions={mobileActions(customer)}
            meta={
              <Stack spacing={0.5}>
                {customer.email ? <MobileField label="Email" value={customer.email} tone="muted" /> : null}
                <MobileField
                  label="Address"
                  value={address ? addressLabel(address) : "No address"}
                  tone={address ? undefined : "muted"}
                />
                <MobileField
                  label="Contacts / addresses"
                  value={`${contactsByCustomer.get(customer.id)?.length ?? 0} / ${
                    addressesByCustomer.get(customer.id)?.length ?? 0
                  }`}
                />
                <MobileField
                  label="Added"
                  value={formatDate(customer.createdAt)}
                  tone="muted"
                />
              </Stack>
            }
          />
        );
      }}
    />
  );
}
