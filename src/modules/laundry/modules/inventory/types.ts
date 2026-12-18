import type {
  Item,
  Order,
  OrderLine,
  OrderLineConsumable,
  ServiceConsumable,
  StockMovementType,
} from "../../db/types";
import type { StatusTone } from "../../shared/components/StatusChip";

export type StockRow = {
  item: Item;
  onHand: number;
  reserved: number;
  available: number;
  low: boolean;
  suggestedQty?: number;
};

export type MovementFilters = {
  itemId: string | null;
  type: StockMovementType | null;
  search: string;
};

export type RestockInput = {
  itemId: string;
  quantity: number;
  note: string;
};

export type AdjustmentInput = {
  itemId: string;
  quantity: number;
  note: string;
  reason?: string;
};

export type InventoryTab = "stock" | "movements" | "recipes" | "purchasing" | "counts" | "suppliers";

export const STOCK_MOVEMENT_LABEL: Record<StockMovementType, string> = {
  Reservation: "Reservation",
  Release: "Release",
  ServiceConsumption: "Service consumption",
  ServiceConsumptionReversal: "Consumption reversal",
  Sale: "Sale",
  SaleReversal: "Sale reversal",
  Adjustment: "Adjustment",
  Restock: "Restock",
  Wastage: "Wastage",
  CycleCount: "Cycle count",
  PurchaseReceipt: "Purchase receipt",
};

export const STOCK_MOVEMENT_TONE: Record<StockMovementType, StatusTone> = {
  Reservation: "neutral",
  Release: "neutral",
  ServiceConsumption: "info",
  ServiceConsumptionReversal: "success",
  Sale: "primary",
  SaleReversal: "success",
  Adjustment: "warning",
  Restock: "success",
  Wastage: "error",
  CycleCount: "warning",
  PurchaseReceipt: "success",
};

export function movementTone(type: StockMovementType): StatusTone {
  return STOCK_MOVEMENT_TONE[type];
}

export const STOCK_MOVEMENT_TYPES: readonly StockMovementType[] = [
  "Restock",
  "Adjustment",
  "Wastage",
  "ServiceConsumption",
  "ServiceConsumptionReversal",
  "Sale",
  "SaleReversal",
  "PurchaseReceipt",
  "CycleCount",
  "Reservation",
  "Release",
];

export type ReservationLine = Pick<
  OrderLine,
  | "id"
  | "orderId"
  | "lineType"
  | "serviceId"
  | "status"
  | "consumptionPostedAt"
  | "consumablesSnapshotAt"
  | "count"
  | "deletedAt"
>;

export type ReservationOrder = Pick<Order, "id" | "status" | "deletedAt">;

export type RecipeRow = {
  serviceId: string;
  itemId: string;
  quantity: number;
};

export type ReservedSource = {
  orders: ReservationOrder[];
  lines: ReservationLine[];
  consumables: Pick<ServiceConsumable, "serviceId" | "itemId" | "quantity">[];
  lineConsumables: Pick<OrderLineConsumable, "orderLineId" | "itemId" | "quantity">[];
};
