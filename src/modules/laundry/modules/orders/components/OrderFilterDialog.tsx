"use client";

import { useState } from "react";
import Autocomplete from "@mui/material/Autocomplete";
import Button from "@mui/material/Button";
import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import type { Employee } from "../../../db/types";
import { DateRangeField } from "../../../shared/components/DateRangeField";
import { FormDialog } from "../../../shared/components/FormDialog";
import { useCustomerOptions } from "../../customers/hooks/useCustomers";
import type { CustomerOption } from "../../customers/types";
import { useEmployees } from "../../employees/hooks/useEmployees";
import { useTags } from "../../tags/hooks/useTags";
import { ORDER_STATUS_OPTIONS } from "../types";
import type { OrderFilters, OrderPaymentState } from "../types";
import { createDefaultOrderFilters } from "../types";

type OrderFilterDialogProps = {
  open: boolean;
  filters: OrderFilters;
  onApply: (filters: OrderFilters) => void;
  onClose: () => void;
};

type StatusOption = { value: OrderFilters["statuses"][number]; label: string };

const STATUS_OPTIONS: StatusOption[] = ORDER_STATUS_OPTIONS;

const PAYMENT_OPTIONS: { value: OrderPaymentState; label: string }[] = [
  { value: "any", label: "Any payment state" },
  { value: "outstanding", label: "Outstanding balance" },
  { value: "paid", label: "Paid in full" },
];

export function OrderFilterDialog({
  open,
  filters,
  onApply,
  onClose,
}: OrderFilterDialogProps) {
  const customers = useCustomerOptions();
  const employees = useEmployees();
  const tags = useTags();
  const [draft, setDraft] = useState<OrderFilters>(filters);

  const [previousOpen, setPreviousOpen] = useState(open);
  if (previousOpen !== open) {
    setPreviousOpen(open);
    if (open) setDraft({ ...filters, date: { ...filters.date } });
  }

  const selectedCustomer =
    (customers ?? []).find((option) => option.value === draft.customerId) ?? null;
  const selectedEmployees = (employees ?? []).filter((employee) =>
    draft.employeeIds.includes(employee.id),
  );
  const selectedTags = (tags ?? []).filter((tag) => draft.tagIds.includes(tag.id));

  const handleApply = () => {
    onApply(draft);
    onClose();
  };

  return (
    <FormDialog
      open={open}
      onClose={onClose}
      title="Filter orders"
      description="Combine filters to narrow the order list. Search still applies on top."
      maxWidth="sm"
      actions={
        <>
          <Button
            color="inherit"
            onClick={() =>
              setDraft({ ...createDefaultOrderFilters(), search: draft.search })
            }
          >
            Reset
          </Button>
          <Button color="inherit" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="contained" onClick={handleApply}>
            Apply filters
          </Button>
        </>
      }
    >
      <Stack spacing={2}>
        <Autocomplete
          multiple
          options={STATUS_OPTIONS}
          value={STATUS_OPTIONS.filter((option) => draft.statuses.includes(option.value))}
          onChange={(_event, value) =>
            setDraft({ ...draft, statuses: value.map((option) => option.value) })
          }
          getOptionLabel={(option) => option.label}
          isOptionEqualToValue={(option, value) => option.value === value.value}
          renderInput={(params) => (
            <TextField {...params} label="Status" size="small" placeholder="Any status" />
          )}
        />

        <Autocomplete
          options={customers ?? []}
          value={selectedCustomer}
          onChange={(_event, value: CustomerOption | null) =>
            setDraft({ ...draft, customerId: value?.value ?? null })
          }
          getOptionLabel={(option) => option.label}
          isOptionEqualToValue={(option, value) => option.value === value.value}
          renderInput={(params) => (
            <TextField {...params} label="Customer" size="small" placeholder="Any customer" />
          )}
        />

        <Autocomplete
          multiple
          options={employees ?? []}
          value={selectedEmployees}
          onChange={(_event, value: Employee[]) =>
            setDraft({ ...draft, employeeIds: value.map((employee) => employee.id) })
          }
          getOptionLabel={(option) => option.name}
          isOptionEqualToValue={(option, value) => option.id === value.id}
          renderInput={(params) => (
            <TextField {...params} label="Employees" size="small" placeholder="Any employee" />
          )}
        />

        <Autocomplete
          multiple
          options={tags ?? []}
          value={selectedTags}
          onChange={(_event, value) =>
            setDraft({ ...draft, tagIds: value.map((tag) => tag.id) })
          }
          getOptionLabel={(option) => option.name}
          isOptionEqualToValue={(option, value) => option.id === value.id}
          renderInput={(params) => (
            <TextField {...params} label="Tags" size="small" placeholder="Any tag" />
          )}
        />

        <DateRangeField value={draft.date} onChange={(date) => setDraft({ ...draft, date })} />

        <FormControl size="small" fullWidth>
          <InputLabel id="order-payment-filter-label">Payment state</InputLabel>
          <Select
            labelId="order-payment-filter-label"
            label="Payment state"
            value={draft.paymentState}
            onChange={(event) =>
              setDraft({ ...draft, paymentState: event.target.value as OrderPaymentState })
            }
          >
            {PAYMENT_OPTIONS.map((option) => (
              <MenuItem key={option.value} value={option.value}>
                {option.label}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Stack>
    </FormDialog>
  );
}
