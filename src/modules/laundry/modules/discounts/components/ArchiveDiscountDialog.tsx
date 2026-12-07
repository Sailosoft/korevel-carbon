"use client";

import type { Discount } from "../../../db/types";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { useUiStore } from "../../../stores/uiStore";
import { archiveDiscount } from "../services/discountService";

type ArchiveDiscountDialogProps = {
  open: boolean;
  discount: Discount | null;
  onClose: () => void;
};

export function ArchiveDiscountDialog({ open, discount, onClose }: ArchiveDiscountDialogProps) {
  const notify = useUiStore((state) => state.notify);

  const handleConfirm = async () => {
    if (!discount) throw new Error("This discount no longer exists.");
    await archiveDiscount(discount.id);
    notify(`${discount.code} archived. The code can be reused.`, "success");
  };

  return (
    <ConfirmDialog
      open={open}
      title="Archive discount"
      description={
        discount
          ? `Archiving ${discount.code} removes it from the order builder. Existing order applications keep their recorded amounts.`
          : "This discount no longer exists."
      }
      confirmLabel="Archive discount"
      onConfirm={handleConfirm}
      onClose={onClose}
    />
  );
}
