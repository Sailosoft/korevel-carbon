export { InventoryPage } from "./components/InventoryPage";
export { StockActionDialog } from "./components/StockActionDialog";
export { useReservedMap, useStockMovements, useStockRows } from "./hooks/useInventory";
export {
  adjust,
  buildStockRows,
  completeServiceLine,
  computeReservedMap,
  loadReservedMap,
  postItemSaleWithin,
  restock,
} from "./services/stockService";
export {
  STOCK_MOVEMENT_LABEL,
  STOCK_MOVEMENT_TYPES,
  type AdjustmentInput,
  type RestockInput,
  type StockRow,
} from "./types";
