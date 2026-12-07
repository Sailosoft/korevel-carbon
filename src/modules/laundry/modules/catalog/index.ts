export { CatalogPage } from "./components/CatalogPage";
export { ItemDialog } from "./components/ItemDialog";
export { ServiceDialog } from "./components/ServiceDialog";
export {
  useActiveItems,
  useActiveServices,
  useItem,
  useItemOptions,
  useItems,
  useServiceConsumables,
  useServiceOptions,
  useServices,
} from "./hooks/useCatalog";
export { archiveItem, saveItem, setItemActive } from "./services/itemService";
export { archiveService, saveService, setServiceActive } from "./services/serviceService";
export {
  countServiceUsageByItem,
  groupConsumablesByService,
  isLowStock,
  sortItemsByName,
  sortServicesByName,
} from "./services/catalogStats";
export type { ItemInput, ServiceInput, SelectOption } from "./types";
