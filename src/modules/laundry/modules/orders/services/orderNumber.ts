import { laundryDb } from "../../../db/database";
import { orderNumberSequence } from "../../../lib/ids";
import { getSettings } from "../../settings/services/settingsService";
import type { AppSettings } from "../../../db/types";

function dateToken(date: Date, format: AppSettings["orderNumber"]["dateFormat"]): string {
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  if (format === "YYYY") return year;
  if (format === "YYYYMM") return `${year}${month}`;
  return `${year}${month}${day}`;
}

function periodStart(date: Date, reset: AppSettings["orderNumber"]["reset"]): Date {
  if (reset === "Yearly") return new Date(date.getFullYear(), 0, 1);
  if (reset === "Monthly") return new Date(date.getFullYear(), date.getMonth(), 1);
  if (reset === "Daily") return new Date(date.getFullYear(), date.getMonth(), date.getDate());
  return new Date(0);
}

export async function generateOrderNumber(now = new Date()): Promise<string> {
  const settings = await getSettings();
  const config = settings.orderNumber;
  const prefix = config.prefix || "LND";
  const datePart = config.includeDate ? `-${dateToken(now, config.dateFormat)}` : "";
  const base = `${prefix}${datePart}-`;
  const start = periodStart(now, config.reset).getTime();
  const allOrders = await laundryDb.orders.toArray();
  let highest = 0;
  for (const order of allOrders) {
    if (!order.orderNumber.startsWith(base)) continue;
    if (config.reset !== "Never") {
      const created = new Date(order.createdAt).getTime();
      if (created < start) continue;
    }
    highest = Math.max(highest, orderNumberSequence(order.orderNumber));
  }

  let sequence = highest + 1;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const candidate = `${base}${String(sequence).padStart(config.padding, "0")}`;
    const clash = await laundryDb.orders.where("orderNumber").equals(candidate).first();
    if (!clash) return candidate;
    sequence += 1;
  }

  throw new Error("Could not allocate a unique order number. Try again.");
}
