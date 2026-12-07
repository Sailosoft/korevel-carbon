"use client";

import type { OrderListRow } from "../types";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { useUiStore } from "../../../stores/uiStore";
import { deleteOrder } from "../services/orderService";

type DeleteOrderDialogProps = {
  open: boolean;
  row: OrderListRow | null;
  onClose: () => void;
};

export function DeleteOrderDialog({ open, row, onClose }: DeleteOrderDialogProps) {
  const notify = useUiStore((state) => state.notify);

  const handleConfirm = async () => {
    if (!row) throw new Error("This order no longer exists.");
    await deleteOrder(row.order.id);
    notify(`${row.order.orderNumber} deleted.`, "success");
  };

  return (
    <ConfirmDialog
      open={open}
      title="Delete order"
      description={
        row
          ? `This removes ${row.order.orderNumber} from order lists. Lines, payments, and discounts are hidden with it.`
          : "This order no longer exists."
      }
      confirmLabel="Delete order"
      onConfirm={handleConfirm}
      onClose={onClose}
    />
  );
}
