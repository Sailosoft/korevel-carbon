"use client";

import { useMemo, useState } from "react";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { Customer } from "../../../db/types";
import { useDebouncedValue } from "../../../hooks/useDebouncedValue";
import { PageHeader } from "../../../shared/components/PageHeader";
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
  const customers = useCustomers();
  const contacts = useAllCustomerContacts();
  const addresses = useAllCustomerAddresses();
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 200);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [deleting, setDeleting] = useState<Customer | null>(null);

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
        onEdit={handleEdit}
        onDelete={setDeleting}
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
    </Stack>
  );
}
