"use client";

import { useState } from "react";
import Autocomplete from "@mui/material/Autocomplete";
import Button from "@mui/material/Button";
import FormControlLabel from "@mui/material/FormControlLabel";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import type { Employee } from "../../../db/types";
import { DateRangeField } from "../../../shared/components/DateRangeField";
import { FormDialog } from "../../../shared/components/FormDialog";
import { useCustomerOptions } from "../../customers/hooks/useCustomers";
import type { CustomerOption } from "../../customers/types";
import { useEmployees } from "../../employees/hooks/useEmployees";
import { LINE_STATUS_LABEL } from "../../orders/types";
import { useTags } from "../../tags/hooks/useTags";
import {
  createDefaultFulfillmentFilters,
  FULFILLMENT_STATUSES,
  type FulfillmentFilters,
} from "../types";

type FulfillmentFilterDialogProps = {
  open: boolean;
  filters: FulfillmentFilters;
  onApply: (filters: FulfillmentFilters) => void;
  onClose: () => void;
};

const STATUS_OPTIONS = FULFILLMENT_STATUSES.map((status) => ({
  value: status,
  label: LINE_STATUS_LABEL[status],
}));

export function FulfillmentFilterDialog({
  open,
  filters,
  onApply,
  onClose,
}: FulfillmentFilterDialogProps) {
  const customers = useCustomerOptions();
  const employees = useEmployees();
  const tags = useTags();
  const [draft, setDraft] = useState<FulfillmentFilters>(filters);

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
      title="Filter fulfillment"
      description="Confirmed service lines are shown here. Combine filters to focus the work queue."
      maxWidth="sm"
      actions={
        <>
          <Button
            color="inherit"
            onClick={() =>
              setDraft({ ...createDefaultFulfillmentFilters(), search: draft.search })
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
            <TextField {...params} label="Line status" size="small" placeholder="Any status" />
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

        <FormControlLabel
          control={
            <Switch
              checked={draft.unassignedOnly}
              onChange={(event) => setDraft({ ...draft, unassignedOnly: event.target.checked })}
            />
          }
          label="Unassigned only"
        />
        <FormControlLabel
          control={
            <Switch
              checked={draft.overdueOnly}
              onChange={(event) => setDraft({ ...draft, overdueOnly: event.target.checked })}
            />
          }
          label="Overdue only"
        />
      </Stack>
    </FormDialog>
  );
}
