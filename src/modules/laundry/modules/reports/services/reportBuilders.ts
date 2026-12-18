import type {
  AppliedDiscount,
  Category,
  Customer,
  Discount,
  Employee,
  Item,
  Order,
  OrderLine,
  OrderLineEmployee,
  OrderTag,
  Payment,
  Refund,
  Service,
  Tag,
} from "../../../db/types";
import { resolveDateRange, isWithinDateRange, type DateRangeValue } from "../../../lib/dateRange";

export type ReportData = {
  orders: Order[];
  orderLines: OrderLine[];
  payments: Payment[];
  refunds: Refund[];
  customers: Customer[];
  employees: Employee[];
  services: Service[];
  items: Item[];
  tags: Tag[];
  orderTags: OrderTag[];
  lineEmployees: OrderLineEmployee[];
  categories: Category[];
  orderTotals?: { orderId: string; subtotal: number }[];
  discounts?: Discount[];
  appliedDiscounts?: AppliedDiscount[];
};

export type Bucket = "Hour" | "Day" | "Week" | "Month";

function bucketKey(date: Date, bucket: Bucket): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  if (bucket === "Hour") return `${y}-${m}-${d} ${String(date.getHours()).padStart(2, "0")}:00`;
  if (bucket === "Month") return `${y}-${m}`;
  if (bucket === "Week") {
    const copy = new Date(y, date.getMonth(), date.getDate());
    const day = copy.getDay();
    const diff = (day + 6) % 7;
    copy.setDate(copy.getDate() - diff);
    return `W ${copy.getFullYear()}-${String(copy.getMonth() + 1).padStart(2, "0")}-${String(copy.getDate()).padStart(2, "0")}`;
  }
  return `${y}-${m}-${d}`;
}

function inRange(iso: string | null | undefined, range: DateRangeValue): boolean {
  if (!iso) return false;
  const resolved = resolveDateRange(range);
  return resolved === null ? true : isWithinDateRange(iso, resolved);
}

const SALES_STATUSES = new Set(["Pending", "Confirmed", "Fulfilled", "Refunded"]);

function liveLines(data: ReportData, range: DateRangeValue): { order: Order; line: OrderLine }[] {
  const ordersById = new Map(data.orders.map((order) => [order.id, order]));
  return data.orderLines
    .filter((line) => {
      if (line.deletedAt !== null || line.status === "Cancelled") return false;
      const order = ordersById.get(line.orderId);
      return (
        order !== undefined &&
        order.deletedAt === null &&
        SALES_STATUSES.has(order.status) &&
        inRange(order.createdAt, range)
      );
    })
    .map((line) => ({ order: ordersById.get(line.orderId) as Order, line }));
}

function lineGross(line: OrderLine): number {
  return Math.round(line.unitPriceSnapshot * line.count);
}

function lineNet(line: OrderLine): number {
  return line.lineTotal - line.taxAmount;
}

function lineCogs(line: OrderLine): number {
  return Math.round((line.unitCostSnapshot ?? 0) * line.count);
}

export type SalesReportRow = {
  key: string;
  orders: number;
  sales: number;
  tax: number;
  refunds: number;
  revenue: number;
  collected: number;
};

export function buildSalesByPeriod(
  data: ReportData,
  range: DateRangeValue,
  bucket: Bucket,
): SalesReportRow[] {
  const rows = new Map<string, SalesReportRow>();
  const ensure = (key: string): SalesReportRow => {
    let row = rows.get(key);
    if (!row) {
      row = { key, orders: 0, sales: 0, tax: 0, refunds: 0, revenue: 0, collected: 0 };
      rows.set(key, row);
    }
    return row;
  };
  for (const order of data.orders) {
    if (order.deletedAt !== null || !SALES_STATUSES.has(order.status)) continue;
    if (!inRange(order.createdAt, range)) continue;
    const row = ensure(bucketKey(new Date(order.createdAt), bucket));
    row.orders += 1;
    row.sales += order.subtotal - order.discountTotal + order.shippingFee;
    row.tax += order.taxTotal;
  }
  const activeOrders = new Set(data.orders.filter((order) => order.deletedAt === null).map((order) => order.id));
  for (const payment of data.payments) {
    if (
      !activeOrders.has(payment.orderId) ||
      !(payment.status === "Paid" || payment.status === "PartiallyRefunded" || payment.status === "Refunded") ||
      !inRange(payment.paidAt, range)
    ) {
      continue;
    }
    ensure(bucketKey(new Date(payment.paidAt as string), bucket)).collected += payment.amount;
  }
  for (const refund of data.refunds) {
    if (refund.status !== "Completed" || !inRange(refund.refundedAt, range)) continue;
    const row = ensure(bucketKey(new Date(refund.refundedAt as string), bucket));
    row.refunds += refund.amount;
    row.collected -= refund.amount;
  }
  return Array.from(rows.values())
    .map((row) => ({ ...row, revenue: row.sales - row.refunds }))
    .sort((a, b) => a.key.localeCompare(b.key));
}

export type BreakdownDimension = "Service" | "Item" | "Employee" | "Customer" | "Tag" | "Category";

export type BreakdownRow = {
  key: string;
  label: string;
  quantity: number;
  lines: number;
  gross: number;
  discounts: number;
  tax: number;
  net: number;
  cogs: number;
  profit: number;
};

export function buildBreakdown(
  data: ReportData,
  range: DateRangeValue,
  dimension: BreakdownDimension,
): BreakdownRow[] {
  const rows = new Map<string, BreakdownRow>();
  const add = (
    key: string,
    label: string,
    line: OrderLine,
    factor = 1,
    orderDiscount = 0,
  ) => {
    let row = rows.get(key);
    if (!row) {
      row = {
        key,
        label,
        quantity: 0,
        lines: 0,
        gross: 0,
        discounts: 0,
        tax: 0,
        net: 0,
        cogs: 0,
        profit: 0,
      };
      rows.set(key, row);
    }
    const gross = lineGross(line) * factor;
    const discounts = (line.discountAmount + orderDiscount) * factor;
    const tax = line.taxAmount * factor;
    const net = lineNet(line) * factor - orderDiscount * factor;
    const cogs = lineCogs(line) * factor;
    row.quantity += line.count * factor;
    row.lines += factor;
    row.gross += gross;
    row.discounts += discounts;
    row.tax += tax;
    row.net += net;
    row.cogs += cogs;
    row.profit += net - cogs;
  };

  const customersById = new Map(data.customers.map((customer) => [customer.id, customer]));
  const servicesById = new Map(data.services.map((service) => [service.id, service]));
  const itemsById = new Map(data.items.map((item) => [item.id, item]));
  const employeesById = new Map(data.employees.map((employee) => [employee.id, employee]));
  const categoriesById = new Map(data.categories.map((category) => [category.id, category]));
  const tagsById = new Map(data.tags.map((tag) => [tag.id, tag]));
  const tagsByOrder = new Map<string, string[]>();
  for (const link of data.orderTags) {
    const list = tagsByOrder.get(link.orderId) ?? [];
    list.push(link.tagId);
    tagsByOrder.set(link.orderId, list);
  }
  const assignedByLine = new Map<string, string[]>();
  for (const row of data.lineEmployees) {
    const list = assignedByLine.get(row.orderLineId) ?? [];
    list.push(row.employeeId);
    assignedByLine.set(row.orderLineId, list);
  }
  const orderDiscountById = new Map<string, number>();
  for (const order of data.orders) {
    orderDiscountById.set(order.id, order.discountTotal ?? 0);
  }

  const lines = liveLines(data, range);
  for (const { order, line } of lines) {
    const orderDiscountAllocated =
      lines.filter((entry) => entry.order.id === order.id).length > 0
        ? Math.round((orderDiscountById.get(order.id) ?? 0) / lines.filter((entry) => entry.order.id === order.id).length)
        : 0;
    if (dimension === "Service") {
      const id = line.serviceId ?? "unassigned";
      add(id, servicesById.get(id)?.name ?? (line.lineType === "Service" ? line.description : "Non-service"), line, 1, orderDiscountAllocated);
    } else if (dimension === "Item") {
      const id = line.itemId ?? "non-item";
      add(id, itemsById.get(id)?.name ?? (line.lineType === "Item" ? line.description : "Non-item"), line, 1, orderDiscountAllocated);
    } else if (dimension === "Customer") {
      add(order.customerId, customersById.get(order.customerId)?.name ?? "Unknown customer", line, 1, orderDiscountAllocated);
    } else if (dimension === "Category") {
      const id = line.serviceId ? servicesById.get(line.serviceId)?.categoryId : line.itemId ? itemsById.get(line.itemId)?.categoryId : null;
      const categoryId = id ?? "uncategorized";
      add(categoryId, id ? categoriesById.get(id)?.name ?? "Uncategorized" : "Uncategorized", line, 1, orderDiscountAllocated);
    } else if (dimension === "Employee") {
      const assignees = (assignedByLine.get(line.id) ?? []).filter((id) => employeesById.has(id));
      if (assignees.length === 0) {
        add("unassigned", "Unassigned", line, 1, orderDiscountAllocated);
      } else {
        const factor = 1 / assignees.length;
        for (const employeeId of assignees) {
          add(employeeId, employeesById.get(employeeId)?.name ?? "Employee", line, factor, orderDiscountAllocated * factor);
        }
      }
    } else if (dimension === "Tag") {
      const tagIds = tagsByOrder.get(order.id) ?? [];
      if (tagIds.length === 0) {
        add("untagged", "Untagged", line, 1, orderDiscountAllocated);
      } else {
        for (const tagId of tagIds) {
          add(tagId, tagsById.get(tagId)?.name ?? "Tag", line, 1, orderDiscountAllocated);
        }
      }
    }
  }
  return Array.from(rows.values()).sort((a, b) => b.net - a.net);
}

export type TaxReportRow = {
  rate: number;
  taxableNet: number;
  tax: number;
  gross: number;
};

export function buildTaxSummary(data: ReportData, range: DateRangeValue): TaxReportRow[] {
  const rows = new Map<number, TaxReportRow>();
  for (const { line } of liveLines(data, range)) {
    const rate = line.taxRate;
    let row = rows.get(rate);
    if (!row) {
      row = { rate, taxableNet: 0, tax: 0, gross: 0 };
      rows.set(rate, row);
    }
    const net = lineNet(line);
    row.taxableNet += net;
    row.tax += line.taxAmount;
    row.gross += net + line.taxAmount;
  }
  return Array.from(rows.values()).sort((a, b) => a.rate - b.rate);
}

export type ProfitRow = {
  key: string;
  label: string;
  revenue: number;
  cogs: number;
  profit: number;
  margin: number;
};

export function buildProfitReport(data: ReportData, range: DateRangeValue): ProfitRow[] {
  const lines = liveLines(data, range);
  const orderIds = new Set(lines.map((entry) => entry.order.id));
  const orders = data.orders.filter(
    (order) =>
      order.deletedAt === null &&
      SALES_STATUSES.has(order.status) &&
      orderIds.has(order.id) &&
      inRange(order.createdAt, range),
  );
  const orderRevenue = orders.reduce(
    (sum, order) => sum + order.subtotal - order.discountTotal + order.shippingFee,
    0,
  );
  const refunds = data.refunds
    .filter((refund) => refund.status === "Completed" && inRange(refund.refundedAt, range))
    .reduce((sum, refund) => sum + refund.amount, 0);
  const cogs = lines.reduce((sum, entry) => sum + lineCogs(entry.line), 0);
  const revenue = orderRevenue - refunds;
  const profit = revenue - cogs;
  const overall: ProfitRow = {
    key: "total",
    label: "All sales",
    revenue,
    cogs,
    profit,
    margin: revenue > 0 ? (profit / revenue) * 100 : 0,
  };
  const byService = buildBreakdown(data, range, "Service").map((row) => ({
    key: row.key,
    label: row.label,
    revenue: row.net,
    cogs: row.cogs,
    profit: row.profit,
    margin: row.net > 0 ? (row.profit / row.net) * 100 : 0,
  }));
  return [overall, ...byService];
}

export type CollectionTrendRow = {
  key: string;
  captured: number;
  refunds: number;
  net: number;
  byMethod: Record<string, number>;
};

export function buildCollectedTrend(
  data: ReportData,
  range: DateRangeValue,
  bucket: Bucket,
): CollectionTrendRow[] {
  const rows = new Map<string, CollectionTrendRow>();
  const ensure = (key: string): CollectionTrendRow => {
    let row = rows.get(key);
    if (!row) {
      row = { key, captured: 0, refunds: 0, net: 0, byMethod: {} };
      rows.set(key, row);
    }
    return row;
  };
  for (const payment of data.payments) {
    if (
      !(payment.status === "Paid" || payment.status === "PartiallyRefunded" || payment.status === "Refunded") ||
      !inRange(payment.paidAt, range)
    ) {
      continue;
    }
    const key = bucketKey(new Date(payment.paidAt as string), bucket);
    const row = ensure(key);
    row.captured += payment.amount;
    row.net += payment.amount;
    row.byMethod[payment.method] = (row.byMethod[payment.method] ?? 0) + payment.amount;
  }
  for (const refund of data.refunds) {
    if (refund.status !== "Completed" || !inRange(refund.refundedAt, range)) continue;
    const key = bucketKey(new Date(refund.refundedAt as string), bucket);
    const row = ensure(key);
    row.refunds += refund.amount;
    row.net -= refund.amount;
  }
  return Array.from(rows.values()).sort((a, b) => a.key.localeCompare(b.key));
}

export function emptyReportData(): ReportData {
  return {
    orders: [],
    orderLines: [],
    payments: [],
    refunds: [],
    customers: [],
    employees: [],
    services: [],
    items: [],
    tags: [],
    orderTags: [],
    lineEmployees: [],
    categories: [],
  };
}
