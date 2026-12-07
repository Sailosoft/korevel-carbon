import { laundryDb } from "../../../db/database";
import { buildOrderNumber, orderNumberSequence } from "../../../lib/ids";

function orderDatePrefix(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `LND-${year}${month}${day}-`;
}

export async function generateOrderNumber(now = new Date()): Promise<string> {
  const prefix = orderDatePrefix(now);
  const todaysOrders = await laundryDb.orders.where("orderNumber").startsWith(prefix).toArray();
  let highest = 0;
  for (const order of todaysOrders) {
    highest = Math.max(highest, orderNumberSequence(order.orderNumber));
  }

  let sequence = highest + 1;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const candidate = buildOrderNumber(now, sequence);
    const clash = await laundryDb.orders.where("orderNumber").equals(candidate).first();
    if (!clash) return candidate;
    sequence += 1;
  }

  throw new Error("Could not allocate a unique order number. Try again.");
}
