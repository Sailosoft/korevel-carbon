"use client";

import type { Customer } from "../../../db/types";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { useUiStore } from "../../../stores/uiStore";
import { deleteCustomer } from "../services/customerService";

type DeleteCustomerDialogProps = {
  open: boolean;
  customer: Customer | null;
  onClose: () => void;
};

export function DeleteCustomerDialog({ open, customer, onClose }: DeleteCustomerDialogProps) {
  const notify = useUiStore((state) => state.notify);

  const handleConfirm = async () => {
    if (!customer) throw new Error("This customer no longer exists.");
    await deleteCustomer(customer.id);
    notify(`${customer.name} archived. Existing orders keep their history.`, "success");
  };

  return (
    <ConfirmDialog
      open={open}
      title="Archive customer"
      description={
        customer
          ? `This hides ${customer.name} from customer lists and selectors. Their existing orders and history are kept.`
          : "This customer no longer exists."
      }
      confirmLabel="Archive customer"
      onConfirm={handleConfirm}
      onClose={onClose}
    />
  );
}
