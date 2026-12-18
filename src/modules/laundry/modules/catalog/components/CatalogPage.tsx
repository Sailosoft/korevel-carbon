"use client";

import { useMemo, useState } from "react";
import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";
import type { Item, Service } from "../../../db/types";
import { useDebouncedValue } from "../../../hooks/useDebouncedValue";
import { PageHeader } from "../../../shared/components/PageHeader";
import { useUiStore } from "../../../stores/uiStore";
import { useCategories, useItems, useServiceConsumables, useServices } from "../hooks/useCatalog";
import { CategoriesPanel } from "./CategoriesPanel";
import {
  countConsumablesByService,
  countServiceUsageByItem,
  filterItems,
  filterServices,
  groupConsumablesByService,
} from "../services/catalogStats";
import { setItemActive } from "../services/itemService";
import { setServiceActive } from "../services/serviceService";
import type { CatalogTab } from "../types";
import { ArchiveItemDialog, ArchiveServiceDialog } from "./ArchiveDialogs";
import { CatalogToolbar } from "./CatalogToolbar";
import { ItemDialog } from "./ItemDialog";
import { ItemsTable } from "./ItemsTable";
import { ServiceDialog } from "./ServiceDialog";
import { ServicesTable } from "./ServicesTable";

export function CatalogPage() {
  const services = useServices();
  const items = useItems();
  const categories = useCategories();
  const consumables = useServiceConsumables();
  const notify = useUiStore((state) => state.notify);

  const [tab, setTab] = useState<CatalogTab>("services");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [search, setSearch] = useState("");
  const [activeOnly, setActiveOnly] = useState(false);
  const debouncedSearch = useDebouncedValue(search, 200);

  const [serviceDialogOpen, setServiceDialogOpen] = useState(false);
  const [editingService, setEditingService] = useState<Service | null>(null);
  const [archivingService, setArchivingService] = useState<Service | null>(null);

  const [itemDialogOpen, setItemDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Item | null>(null);
  const [archivingItem, setArchivingItem] = useState<Item | null>(null);

  const filters = { search: debouncedSearch, activeOnly };

  const consumableCounts = useMemo(
    () => countConsumablesByService(consumables ?? []),
    [consumables],
  );
  const usageCounts = useMemo(
    () => countServiceUsageByItem(consumables ?? []),
    [consumables],
  );
  const consumablesByService = useMemo(
    () => groupConsumablesByService(consumables ?? []),
    [consumables],
  );

  const serviceRows = useMemo(
    () =>
      filterServices(services ?? [], filters).filter(
        (service) => categoryFilter === "" || service.categoryId === categoryFilter,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [services, debouncedSearch, activeOnly, categoryFilter],
  );
  const itemRows = useMemo(
    () =>
      filterItems(items ?? [], filters).filter(
        (item) => categoryFilter === "" || item.categoryId === categoryFilter,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, debouncedSearch, activeOnly, categoryFilter],
  );

  const handleToggleService = async (service: Service) => {
    try {
      await setServiceActive(service.id, !service.isActive);
      notify(`${service.name} ${service.isActive ? "deactivated" : "activated"}.`, "success");
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : String(cause), "error");
    }
  };

  const handleToggleItem = async (item: Item) => {
    try {
      await setItemActive(item.id, !item.isActive);
      notify(`${item.name} ${item.isActive ? "deactivated" : "activated"}.`, "success");
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : String(cause), "error");
    }
  };

  const handleAddService = () => {
    setEditingService(null);
    setServiceDialogOpen(true);
  };

  const handleEditService = (service: Service) => {
    setEditingService(service);
    setServiceDialogOpen(true);
  };

  const handleAddItem = () => {
    setEditingItem(null);
    setItemDialogOpen(true);
  };

  const handleEditItem = (item: Item) => {
    setEditingItem(item);
    setItemDialogOpen(true);
  };

  const loading = services === undefined || items === undefined || consumables === undefined;

  return (
    <Stack spacing={{ xs: 2, sm: 3 }}>
      <PageHeader
        title="Catalog"
        subtitle="Services sold to customers and the physical items they consume or that are sold as add-ons."
      />
      <Tabs
        value={tab}
        variant="fullWidth"
        onChange={(_event, value: CatalogTab) => {
          setTab(value);
          setSearch("");
        }}
        sx={{
          borderBottom: 1,
          borderColor: "divider",
          minHeight: 48,
          "& .MuiTab-root": { minHeight: 48 },
        }}
      >
        <Tab value="services" label="Services" />
        <Tab value="items" label="Items" />
        <Tab value="categories" label="Categories" />
      </Tabs>

      {tab === "categories" ? (
        <CategoriesPanel />
      ) : tab === "services" ? (
        <>
          <CatalogToolbar
            search={search}
            activeOnly={activeOnly}
            searchLabel="Search services"
            addLabel="Add service"
            onSearchChange={setSearch}
            onActiveOnlyChange={setActiveOnly}
            onAdd={handleAddService}
          />
          <FormControl size="small" sx={{ minWidth: 220, alignSelf: { xs: "stretch", sm: "flex-start" } }}>
            <InputLabel id="catalog-service-category-filter">Category</InputLabel>
            <Select
              labelId="catalog-service-category-filter"
              label="Category"
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(String(event.target.value))}
            >
              <MenuItem value="">All categories</MenuItem>
              {(categories ?? [])
                .filter((category) => category.kind === "Service" || category.kind === "Both")
                .map((category) => (
                  <MenuItem key={category.id} value={category.id}>{category.name}</MenuItem>
                ))}
            </Select>
          </FormControl>
          <ServicesTable
            rows={serviceRows}
            consumableCounts={consumableCounts}
            loading={loading}
            onEdit={handleEditService}
            onArchive={setArchivingService}
            onToggleActive={handleToggleService}
          />
          <Typography variant="body2" color="text.secondary">
            {serviceRows.length} of {services?.length ?? 0} services shown
          </Typography>
        </>
      ) : (
        <>
          <CatalogToolbar
            search={search}
            activeOnly={activeOnly}
            searchLabel="Search items"
            addLabel="Add item"
            onSearchChange={setSearch}
            onActiveOnlyChange={setActiveOnly}
            onAdd={handleAddItem}
          />
          <FormControl size="small" sx={{ minWidth: 220, alignSelf: { xs: "stretch", sm: "flex-start" } }}>
            <InputLabel id="catalog-item-category-filter">Category</InputLabel>
            <Select
              labelId="catalog-item-category-filter"
              label="Category"
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(String(event.target.value))}
            >
              <MenuItem value="">All categories</MenuItem>
              {(categories ?? [])
                .filter((category) => category.kind === "Item" || category.kind === "Both")
                .map((category) => (
                  <MenuItem key={category.id} value={category.id}>{category.name}</MenuItem>
                ))}
            </Select>
          </FormControl>
          <ItemsTable
            rows={itemRows}
            usageCounts={usageCounts}
            loading={loading}
            onEdit={handleEditItem}
            onArchive={setArchivingItem}
            onToggleActive={handleToggleItem}
          />
          <Typography variant="body2" color="text.secondary">
            {itemRows.length} of {items?.length ?? 0} items shown
          </Typography>
        </>
      )}

      <ServiceDialog
        open={serviceDialogOpen}
        service={editingService}
        consumables={
          editingService ? (consumablesByService.get(editingService.id) ?? []) : []
        }
        items={items ?? []}
        onClose={() => setServiceDialogOpen(false)}
      />
      <ItemDialog
        open={itemDialogOpen}
        item={editingItem}
        onClose={() => setItemDialogOpen(false)}
      />
      <ArchiveServiceDialog
        open={archivingService !== null}
        service={archivingService}
        onClose={() => setArchivingService(null)}
      />
      <ArchiveItemDialog
        open={archivingItem !== null}
        item={archivingItem}
        onClose={() => setArchivingItem(null)}
      />
    </Stack>
  );
}
