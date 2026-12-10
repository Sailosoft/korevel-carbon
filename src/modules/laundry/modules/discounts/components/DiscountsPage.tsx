"use client";

import { useMemo, useState } from "react";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { Discount } from "../../../db/types";
import { useDebouncedValue } from "../../../hooks/useDebouncedValue";
import { PageHeader } from "../../../shared/components/PageHeader";
import { useUiStore } from "../../../stores/uiStore";
import {
  useDiscounts,
  useDiscountTargetsMap,
} from "../hooks/useDiscounts";
import { filterDiscounts } from "../services/discountStats";
import { setDiscountActive } from "../services/discountService";
import type { DiscountTargets } from "../types";
import { ArchiveDiscountDialog } from "./ArchiveDiscountDialog";
import { DiscountDialog } from "./DiscountDialog";
import { DiscountsTable } from "./DiscountsTable";
import { DiscountsToolbar } from "./DiscountsToolbar";

const EMPTY_TARGETS: DiscountTargets = { serviceIds: [], itemIds: [] };

export function DiscountsPage() {
  const discounts = useDiscounts();
  const targets = useDiscountTargetsMap();
  const notify = useUiStore((state) => state.notify);

  const [search, setSearch] = useState("");
  const [activeOnly, setActiveOnly] = useState(false);
  const debouncedSearch = useDebouncedValue(search, 200);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Discount | null>(null);
  const [archiving, setArchiving] = useState<Discount | null>(null);

  const rows = useMemo(
    () => filterDiscounts(discounts ?? [], { search: debouncedSearch, activeOnly }),
    [discounts, debouncedSearch, activeOnly],
  );

  const targetMap = targets ?? new Map<string, DiscountTargets>();
  const editingTargets = editing ? (targetMap.get(editing.id) ?? EMPTY_TARGETS) : EMPTY_TARGETS;

  const handleAdd = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const handleEdit = (discount: Discount) => {
    setEditing(discount);
    setDialogOpen(true);
  };

  const handleToggleActive = async (discount: Discount) => {
    try {
      await setDiscountActive(discount.id, !discount.isActive);
      notify(`${discount.code} ${discount.isActive ? "deactivated" : "activated"}.`, "success");
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : String(cause), "error");
    }
  };

  return (
    <Stack spacing={{ xs: 2, sm: 3 }}>
      <PageHeader
        title="Discounts"
        subtitle="Percentage or fixed-amount discounts scoped to whole orders, lines, services, or items."
      />
      <DiscountsToolbar
        search={search}
        activeOnly={activeOnly}
        onSearchChange={setSearch}
        onActiveOnlyChange={setActiveOnly}
        onAdd={handleAdd}
      />
      <DiscountsTable
        rows={rows}
        targets={targetMap}
        loading={discounts === undefined || targets === undefined}
        onEdit={handleEdit}
        onArchive={setArchiving}
        onToggleActive={handleToggleActive}
      />
      <Typography variant="body2" color="text.secondary">
        {rows.length} of {discounts?.length ?? 0} discounts shown · usage counts change only when an
        order is placed
      </Typography>
      <DiscountDialog
        open={dialogOpen}
        discount={editing}
        targets={editingTargets}
        onClose={() => setDialogOpen(false)}
      />
      <ArchiveDiscountDialog
        open={archiving !== null}
        discount={archiving}
        onClose={() => setArchiving(null)}
      />
    </Stack>
  );
}
