import { useLiveQuery } from "dexie-react-hooks";
import { laundryDb } from "../../../db/database";
import type { Item, StockMovement } from "../../../db/types";
import { sortItemsByName } from "../../catalog/services/catalogStats";
import {
  buildStockRows,
  computeReservedMap,
  sortMovementsNewestFirst,
} from "../services/stockService";
import type { StockRow } from "../types";

export function useStockRows(): StockRow[] | undefined {
  return useLiveQuery(async () => {
    const [items, orders, lines, consumables, lineConsumables] = await Promise.all([
      laundryDb.items.toArray(),
      laundryDb.orders.toArray(),
      laundryDb.orderLines.toArray(),
      laundryDb.serviceConsumables.toArray(),
      laundryDb.orderLineConsumables.toArray(),
    ]);
    const activeItems = sortItemsByName(items.filter((item) => item.deletedAt === null));
    const reserved = computeReservedMap({ orders, lines, consumables, lineConsumables });
    return buildStockRows(activeItems, reserved);
  }, []);
}

export function useReservedMap(): Map<string, number> | undefined {
  return useLiveQuery(async () => {
    const [orders, lines, consumables, lineConsumables] = await Promise.all([
      laundryDb.orders.toArray(),
      laundryDb.orderLines.toArray(),
      laundryDb.serviceConsumables.toArray(),
      laundryDb.orderLineConsumables.toArray(),
    ]);
    return computeReservedMap({ orders, lines, consumables, lineConsumables });
  }, []);
}

export function useStockMovements(): StockMovement[] | undefined {
  return useLiveQuery(async () => {
    return sortMovementsNewestFirst(await laundryDb.stockMovements.toArray());
  }, []);
}

export function useStockItems(): Item[] | undefined {
  return useLiveQuery(async () => {
    const items = await laundryDb.items.toArray();
    return sortItemsByName(items.filter((item) => item.deletedAt === null));
  }, []);
}

export function useOrderNumberMap(): Map<string, string> | undefined {
  return useLiveQuery(async () => {
    const orders = await laundryDb.orders.toArray();
    return new Map(orders.map((order) => [order.id, order.orderNumber]));
  }, []);
}
