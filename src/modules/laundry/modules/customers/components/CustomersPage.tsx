"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import Stack from "@mui/material/Stack";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import type { Customer } from "../../../db/types";
import { downloadCsv } from "../../../lib/csv";
import { useDebouncedValue } from "../../../hooks/useDebouncedValue";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { PageHeader } from "../../../shared/components/PageHeader";
import { useUiStore } from "../../../stores/uiStore";
import { deleteCustomer } from "../services/customerService";
import { usePermission } from "../../auth/hooks/useAuth";
import { useAllCustomerAddresses, useAllCustomerContacts, useCustomers } from "../hooks/useCustomers";
import {
  filterCustomers,
  groupAddressesByCustomer,
  groupContactsByCustomer,
} from "../services/customerStats";
import { CustomerDialog } from "./CustomerDialog";
import { CustomersTable } from "./CustomersTable";
import { CustomersToolbar } from "./CustomersToolbar";
import { DeleteCustomerDialog } from "./DeleteCustomerDialog";

export function CustomersPage() {
  const router = useRouter();
  const customers = useCustomers();
  const contacts = useAllCustomerContacts();
  const addresses = useAllCustomerAddresses();
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 200);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [deleting, setDeleting] = useState<Customer | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkArchiveOpen, setBulkArchiveOpen] = useState(false);
  const notify = useUiStore((state) => state.notify);
  const canManage = usePermission("customers.manage");
  const canExport = usePermission("reports.export");

  const contactsByCustomer = useMemo(
    () => groupContactsByCustomer(contacts ?? []),
    [contacts],
  );

  const addressesByCustomer = useMemo(
    () => groupAddressesByCustomer(addresses ?? []),
    [addresses],
  );

  const rows = useMemo(
    () => filterCustomers(customers ?? [], { search: debouncedSearch }, contactsByCustomer),
    [customers, debouncedSearch, contactsByCustomer],
  );

  const editingContacts = editing ? (contactsByCustomer.get(editing.id) ?? []) : [];
  const editingAddresses = editing ? (addressesByCustomer.get(editing.id) ?? []) : [];

  const handleAdd = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const handleEdit = (customer: Customer) => {
    setEditing(customer);
    setDialogOpen(true);
  };

  return (
    <Stack spacing={{ xs: 2, sm: 3 }}>
      <PageHeader
        title="Customers"
        subtitle="Register customers and their contact numbers. Archived customers stay attached to order history."
      />
      <CustomersToolbar search={search} onSearchChange={setSearch} onAdd={handleAdd} />
      <CustomersTable
        rows={rows}
        contactsByCustomer={contactsByCustomer}
        addressesByCustomer={addressesByCustomer}
        loading={customers === undefined || contacts === undefined || addresses === undefined}
        onOpen={(customer) => router.push(`/modules/laundry/customers/${customer.id}` as Route)}
        onEdit={handleEdit}
        onDelete={setDeleting}
        selectable
        selectedIds={selectedIds}
        onSelectionChange={setSelectedIds}
        bulkActions={(ids, clear) => (
          <>
            {canExport ? (
              <Button
                size="small"
                variant="outlined"
                onClick={() => {
                  const selected = rows.filter((customer) => ids.includes(customer.id));
                  downloadCsv(
                    "customers-selected",
                    ["Name", "Email", "Contacts", "Loyalty points", "Store credit (PHP)"],
                    selected.map((customer) => [
                      customer.name,
                      customer.email ?? "",
                      (contactsByCustomer.get(customer.id) ?? []).map((contact) => contact.contactNumber).join("; "),
                      customer.loyaltyPoints ?? 0,
                      ((customer.creditBalance ?? 0) / 100).toFixed(2),
                    ]),
                  );
                  notify(`${selected.length} customer(s) exported.`, "success");
                }}
              >
                Export CSV
              </Button>
            ) : null}
            {canManage ? (
              <Button size="small" color="error" variant="outlined" onClick={() => setBulkArchiveOpen(true)}>
                Archive selected
              </Button>
            ) : null}
            <Button size="small" onClick={clear}>Clear</Button>
          </>
        )}
      />
      <Typography variant="body2" color="text.secondary">
        {rows.length} of {customers?.length ?? 0} customers shown · stored offline in IndexedDB
      </Typography>
      <CustomerDialog
        open={dialogOpen}
        customer={editing}
        contacts={editingContacts}
        addresses={editingAddresses}
        onClose={() => setDialogOpen(false)}
      />
      <DeleteCustomerDialog
        open={deleting !== null}
        customer={deleting}
        onClose={() => setDeleting(null)}
      />
      <ConfirmDialog
        open={bulkArchiveOpen}
        onClose={() => setBulkArchiveOpen(false)}
        title="Archive selected customers"
        description={`Archive ${selectedIds.length} customer(s)? They can be restored from Trash.`}
        confirmLabel="Archive customers"
        onConfirm={async () => {
          let succeeded = 0;
          for (const id of selectedIds) {
            try {
              await deleteCustomer(id);
              succeeded += 1;
            } catch {
              // skip failures
            }
          }
          notify(`${succeeded} customer(s) archived.`, "success");
          setSelectedIds([]);
        }}
      />
    </Stack>
  );
}
