"use client";

import type { Item, Service } from "../../../db/types";
import { formatQuantity } from "../../../lib/format";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { useUiStore } from "../../../stores/uiStore";
import { archiveService } from "../services/serviceService";
import { archiveItem } from "../services/itemService";
import { ITEM_UNIT_LABEL } from "../types";

type ArchiveServiceDialogProps = {
  open: boolean;
  service: Service | null;
  onClose: () => void;
};

export function ArchiveServiceDialog({ open, service, onClose }: ArchiveServiceDialogProps) {
  const notify = useUiStore((state) => state.notify);

  const handleConfirm = async () => {
    if (!service) throw new Error("This service no longer exists.");
    await archiveService(service.id);
    notify(`${service.name} archived. The SKU can be reused.`, "success");
  };

  return (
    <ConfirmDialog
      open={open}
      title="Archive service"
      description={
        service
          ? `Archiving ${service.name} hides it from the catalog and order builder. Existing order lines keep their snapshots.`
          : "This service no longer exists."
      }
      confirmLabel="Archive service"
      onConfirm={handleConfirm}
      onClose={onClose}
    />
  );
}

type ArchiveItemDialogProps = {
  open: boolean;
  item: Item | null;
  onClose: () => void;
};

export function ArchiveItemDialog({ open, item, onClose }: ArchiveItemDialogProps) {
  const notify = useUiStore((state) => state.notify);

  const handleConfirm = async () => {
    if (!item) throw new Error("This item no longer exists.");
    await archiveItem(item.id);
    notify(`${item.name} archived. Historical movements are kept.`, "success");
  };

  const stockHint =
    item && item.stockQuantity !== 0
      ? ` It still holds ${formatQuantity(item.stockQuantity, ITEM_UNIT_LABEL[item.unit])}; adjust stock before archiving if needed.`
      : "";

  return (
    <ConfirmDialog
      open={open}
      title="Archive item"
      description={
        item
          ? `Archiving ${item.name} prevents it from being sold or consumed. Movement history is retained.${stockHint}`
          : "This item no longer exists."
      }
      confirmLabel="Archive item"
      onConfirm={handleConfirm}
      onClose={onClose}
    />
  );
}
