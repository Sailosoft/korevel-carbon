export const ID_PREFIX = {
  customer: "cus",
  contact: "con",
  address: "adr",
  service: "svc",
  consumable: "scm",
  item: "itm",
  order: "ord",
  line: "oln",
  lineConsumable: "olc",
  orderEvent: "oev",
  employee: "emp",
  orderEmployee: "oem",
  discount: "dsc",
  discountService: "dsv",
  discountItem: "dit",
  appliedDiscount: "apd",
  payment: "pay",
  refund: "ref",
  stockMovement: "stm",
  tag: "tag",
  orderTag: "otg",
  orderNote: "onote",
  role: "rol",
  user: "usr",
  activity: "act",
  category: "cat",
  lineEmployee: "ole",
  machine: "mac",
  machineLog: "mlg",
  orderMachine: "omc",
  garment: "gmt",
  garmentIssue: "gis",
  loyalty: "lty",
  package: "pkg",
  customerPackage: "cpk",
  subscriptionPlan: "sbp",
  customerSubscription: "sub",
  subscriptionBilling: "sbl",
  supplier: "sup",
  purchaseOrder: "pur",
  purchaseOrderLine: "pol",
  stockCount: "stc",
  stockCountLine: "scl",
  expense: "exp",
  drawerSession: "cds",
  cashMovement: "csh",
  discountOverride: "dov",
} as const;

export function newId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

export function buildOrderNumber(date: Date, sequence: number): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `LND-${year}${month}${day}-${String(sequence).padStart(4, "0")}`;
}

export function orderNumberSequence(orderNumber: string): number {
  const match = /(\d+)$/.exec(orderNumber);
  return match ? Number(match[1]) : 0;
}
