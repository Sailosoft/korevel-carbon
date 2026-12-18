"use client";

import { useMemo, useState } from "react";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";
import type { Item } from "../../../db/types";
import { useDebouncedValue } from "../../../hooks/useDebouncedValue";
import { PageHeader } from "../../../shared/components/PageHeader";
import {
  useServiceConsumables,
  useServices,
} from "../../catalog/hooks/useCatalog";
import { groupConsumablesByService } from "../../catalog/services/catalogStats";
import type { SelectOption } from "../../catalog/types";
import {
  useOrderNumberMap,
  useStockItems,
  useStockMovements,
  useStockRows,
} from "../hooks/useInventory";
import type { InventoryTab, MovementFilters, StockRow } from "../types";
import { MovementsTable } from "./MovementsTable";
import { MovementsToolbar } from "./MovementsToolbar";
import { PurchasingPanel } from "./PurchasingPanel";
import { RecipesPanel } from "./RecipesPanel";
import { StockActionDialog } from "./StockActionDialog";
import { StockCountsPanel } from "./StockCountsPanel";
import { StockTable } from "./StockTable";
import { SuppliersPanel } from "./SuppliersPanel";

type ActionState = {
  mode: "restock" | "adjust" | "wastage";
  item: Item;
};

export function InventoryPage() {
  const stockRows = useStockRows();
  const items = useStockItems();
  const movements = useStockMovements();
  const orderNumbers = useOrderNumberMap();
  const services = useServices();
  const consumables = useServiceConsumables();

  const [tab, setTab] = useState<InventoryTab>("stock");
  const [action, setAction] = useState<ActionState | null>(null);
  const [filters, setFilters] = useState<MovementFilters>({
    itemId: null,
    type: null,
    search: "",
  });
  const debouncedSearch = useDebouncedValue(filters.search, 200);

  const itemsById = useMemo(
    () => new Map<string, Item>((items ?? []).map((item) => [item.id, item])),
    [items],
  );

  const itemOptions = useMemo<SelectOption[]>(
    () =>
      (items ?? []).map((item) => ({
        value: item.id,
        label: item.sku ? `${item.sku} — ${item.name}` : item.name,
      })),
    [items],
  );

  const consumablesByService = useMemo(
    () => groupConsumablesByService(consumables ?? []),
    [consumables],
  );

  const movementRows = useMemo(() => {
    const needle = debouncedSearch.trim().toLowerCase();
    return (movements ?? []).filter((movement) => {
      if (filters.itemId !== null && movement.itemId !== filters.itemId) return false;
      if (filters.type !== null && movement.type !== filters.type) return false;
      if (needle === "") return true;
      const item = itemsById.get(movement.itemId);
      return [item?.name ?? "", item?.sku ?? "", movement.note ?? ""].some((value) =>
        value.toLowerCase().includes(needle),
      );
    });
  }, [movements, filters.itemId, filters.type, debouncedSearch, itemsById]);

  const lowStockCount = (stockRows ?? []).filter((row) => row.low).length;

  const handleRestock = (row: StockRow) => setAction({ mode: "restock", item: row.item });
  const handleAdjust = (row: StockRow) => setAction({ mode: "adjust", item: row.item });
  const handleWastage = (row: StockRow) => setAction({ mode: "wastage", item: row.item });

  return (
    <Stack spacing={{ xs: 2, sm: 3 }}>
      <PageHeader
        title="Inventory"
        subtitle="Physical stock, movement ledger, recipes, purchasing, cycle counts and wastage."
      />
      <Tabs
        value={tab}
        variant="scrollable"
        scrollButtons="auto"
        onChange={(_event, value: InventoryTab) => setTab(value)}
        sx={{
          borderBottom: 1,
          borderColor: "divider",
          minHeight: 48,
          "& .MuiTab-root": { minHeight: 48 },
        }}
      >
        <Tab value="stock" label="Stock" />
        <Tab value="movements" label="Movements" />
        <Tab value="recipes" label="Recipes" />
        <Tab value="purchasing" label="Purchasing" />
        <Tab value="counts" label="Cycle counts" />
        <Tab value="suppliers" label="Suppliers" />
      </Tabs>

      {tab === "stock" ? (
        <>
          <Typography variant="body2" color="text.secondary">
            {stockRows?.length ?? 0} item(s) tracked · {lowStockCount} at or below the reorder level
          </Typography>
          <StockTable
            rows={stockRows ?? []}
            loading={stockRows === undefined}
            onRestock={handleRestock}
            onAdjust={handleAdjust}
            onWastage={handleWastage}
          />
        </>
      ) : null}

      {tab === "movements" ? (
        <>
          <MovementsToolbar filters={filters} itemOptions={itemOptions} onFiltersChange={setFilters} />
          <MovementsTable
            rows={movementRows}
            itemsById={itemsById}
            orderNumberById={orderNumbers ?? new Map()}
            loading={movements === undefined || items === undefined || orderNumbers === undefined}
          />
          <Typography variant="body2" color="text.secondary">
            {movementRows.length} of {movements?.length ?? 0} movements shown
          </Typography>
        </>
      ) : null}

      {tab === "recipes" ? (
        <RecipesPanel
          services={services ?? []}
          consumablesByService={consumablesByService}
          itemsById={itemsById}
        />
      ) : null}

      {tab === "purchasing" ? <PurchasingPanel stockRows={stockRows ?? []} /> : null}
      {tab === "counts" ? <StockCountsPanel /> : null}
      {tab === "suppliers" ? <SuppliersPanel /> : null}

      <StockActionDialog
        open={action !== null}
        mode={action?.mode ?? "restock"}
        item={action?.item ?? null}
        onClose={() => setAction(null)}
      />
    </Stack>
  );
}
