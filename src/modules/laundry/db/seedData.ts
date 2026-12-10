import type {
  AppliedDiscount,
  Customer,
  CustomerAddress,
  CustomerContact,
  Discount,
  DiscountItem,
  DiscountService,
  Employee,
  Item,
  Order,
  OrderEmployee,
  OrderLine,
  OrderLineStatus,
  OrderNote,
  OrderStatus,
  OrderTag,
  Payment,
  PaymentMethod,
  Refund,
  Service,
  ServiceConsumable,
  StockMovement,
  Tag,
} from "./types";
import { CURRENCY } from "../lib/money";
import {
  computeDiscountAmount,
  computeEligibleBase,
  computeOrderTotals,
  lineNetOf,
} from "../lib/totals";

const OPENING_DATE = "2026-11-01T00:00:00.000Z";
const DEFAULT_TAX_RATE = 0;

function roundQuantity(value: number): number {
  return Math.round(value * 1000) / 1000;
}

type ItemDefinition = {
  id: string;
  sku: string;
  name: string;
  description: string;
  unit: Item["unit"];
  value: number;
  opening: number;
  reorderLevel: number | null;
  isActive: boolean;
};

const ITEM_DEFINITIONS: ItemDefinition[] = [
  {
    id: "itm-01",
    sku: "DET-LIQ",
    name: "Liquid Detergent",
    description: "Concentrated laundry detergent.",
    unit: "l",
    value: 18000,
    opening: 40,
    reorderLevel: 5,
    isActive: true,
  },
  {
    id: "itm-02",
    sku: "SOFT-LIQ",
    name: "Fabric Softener",
    description: "Standard fabric softener.",
    unit: "l",
    value: 15000,
    opening: 30,
    reorderLevel: 5,
    isActive: true,
  },
  {
    id: "itm-03",
    sku: "BLEACH",
    name: "Bleach",
    description: "Chlorine bleach for whites and curtains.",
    unit: "ml",
    value: 20,
    opening: 5000,
    reorderLevel: 5000,
    isActive: true,
  },
  {
    id: "itm-04",
    sku: "SCENT",
    name: "Scent Booster",
    description: "Long-lasting scent booster beads.",
    unit: "g",
    value: 50,
    opening: 3000,
    reorderLevel: 300,
    isActive: true,
  },
  {
    id: "itm-05",
    sku: "BAG",
    name: "Garment Bag",
    description: "Reusable protective garment bag.",
    unit: "pcs",
    value: 2500,
    opening: 100,
    reorderLevel: 20,
    isActive: true,
  },
  {
    id: "itm-06",
    sku: "HANGER",
    name: "Wooden Hanger",
    description: "Premium wooden hanger.",
    unit: "pcs",
    value: 1500,
    opening: 26,
    reorderLevel: 30,
    isActive: true,
  },
  {
    id: "itm-07",
    sku: "STAIN",
    name: "Stain Remover",
    description: "Spot-treatment solution.",
    unit: "ml",
    value: 30,
    opening: 2000,
    reorderLevel: 200,
    isActive: true,
  },
  {
    id: "itm-08",
    sku: "DRY-SHEET",
    name: "Dryer Sheet",
    description: "Single-use dryer sheet.",
    unit: "pcs",
    value: 800,
    opening: 80,
    reorderLevel: 15,
    isActive: true,
  },
];

type ServiceDefinition = {
  id: string;
  sku: string;
  name: string;
  description: string;
  value: number;
  estimatedMinutes: number | null;
  recipe: { itemId: string; quantity: number }[];
};

const SERVICE_DEFINITIONS: ServiceDefinition[] = [
  {
    id: "svc-01",
    sku: "WASH-FOLD",
    name: "Wash & Fold",
    description: "Everyday wash, dry, and fold service.",
    value: 35000,
    estimatedMinutes: 240,
    recipe: [
      { itemId: "itm-01", quantity: 0.08 },
      { itemId: "itm-02", quantity: 0.05 },
      { itemId: "itm-05", quantity: 1 },
    ],
  },
  {
    id: "svc-02",
    sku: "DRY-CLEAN",
    name: "Dry Clean",
    description: "Solvent dry cleaning for delicate garments.",
    value: 65000,
    estimatedMinutes: 1440,
    recipe: [
      { itemId: "itm-07", quantity: 20 },
      { itemId: "itm-06", quantity: 2 },
      { itemId: "itm-05", quantity: 1 },
    ],
  },
  {
    id: "svc-03",
    sku: "IRON",
    name: "Iron & Press",
    description: "Professional pressing and finishing.",
    value: 25000,
    estimatedMinutes: 60,
    recipe: [{ itemId: "itm-06", quantity: 1 }],
  },
  {
    id: "svc-04",
    sku: "COMFORTER",
    name: "Full Load Comforter",
    description: "Oversized load for comforters and duvets.",
    value: 90000,
    estimatedMinutes: 480,
    recipe: [
      { itemId: "itm-01", quantity: 0.15 },
      { itemId: "itm-02", quantity: 0.1 },
      { itemId: "itm-08", quantity: 2 },
    ],
  },
  {
    id: "svc-05",
    sku: "DELICATE",
    name: "Delicate Wash",
    description: "Gentle cycle for delicate fabrics.",
    value: 48000,
    estimatedMinutes: 180,
    recipe: [
      { itemId: "itm-01", quantity: 0.05 },
      { itemId: "itm-02", quantity: 0.04 },
      { itemId: "itm-05", quantity: 1 },
    ],
  },
  {
    id: "svc-06",
    sku: "STAIN-TREAT",
    name: "Stain Treatment",
    description: "Targeted stain removal before washing.",
    value: 22000,
    estimatedMinutes: 45,
    recipe: [{ itemId: "itm-07", quantity: 30 }],
  },
  {
    id: "svc-07",
    sku: "CURTAIN",
    name: "Curtain Cleaning",
    description: "Deep clean for curtains and drapes.",
    value: 78000,
    estimatedMinutes: 720,
    recipe: [
      { itemId: "itm-01", quantity: 0.12 },
      { itemId: "itm-03", quantity: 15 },
      { itemId: "itm-05", quantity: 2 },
    ],
  },
  {
    id: "svc-08",
    sku: "EXPRESS",
    name: "Express Wash",
    description: "Same-day wash and fold.",
    value: 55000,
    estimatedMinutes: 120,
    recipe: [
      { itemId: "itm-01", quantity: 0.1 },
      { itemId: "itm-02", quantity: 0.06 },
      { itemId: "itm-04", quantity: 5 },
    ],
  },
];

const CUSTOMER_TIMESTAMP = "2026-10-15T09:00:00.000Z";

const CUSTOMERS: Customer[] = [
  { id: "cus-01", name: "Amara Osei", createdAt: CUSTOMER_TIMESTAMP, updatedAt: CUSTOMER_TIMESTAMP, deletedAt: null },
  { id: "cus-02", name: "Liam Novak", createdAt: CUSTOMER_TIMESTAMP, updatedAt: CUSTOMER_TIMESTAMP, deletedAt: null },
  { id: "cus-03", name: "Priya Raman", createdAt: CUSTOMER_TIMESTAMP, updatedAt: CUSTOMER_TIMESTAMP, deletedAt: null },
  { id: "cus-04", name: "Sofia Marchetti", createdAt: CUSTOMER_TIMESTAMP, updatedAt: CUSTOMER_TIMESTAMP, deletedAt: null },
  { id: "cus-05", name: "Kenji Watanabe", createdAt: CUSTOMER_TIMESTAMP, updatedAt: CUSTOMER_TIMESTAMP, deletedAt: null },
  { id: "cus-06", name: "Elena Petrova", createdAt: CUSTOMER_TIMESTAMP, updatedAt: CUSTOMER_TIMESTAMP, deletedAt: null },
];

type ContactSeed = { id: string; customerId: string; number: string; isMain: boolean };

const CONTACT_SEEDS: ContactSeed[] = [
  { id: "con-01-1", customerId: "cus-01", number: "+63 917 555 0101", isMain: true },
  { id: "con-01-2", customerId: "cus-01", number: "+63 917 555 0102", isMain: false },
  { id: "con-02-1", customerId: "cus-02", number: "+63 918 555 0201", isMain: true },
  { id: "con-03-1", customerId: "cus-03", number: "+63 919 555 0301", isMain: true },
  { id: "con-03-2", customerId: "cus-03", number: "+63 919 555 0302", isMain: false },
  { id: "con-04-1", customerId: "cus-04", number: "+63 920 555 0401", isMain: true },
  { id: "con-05-1", customerId: "cus-05", number: "+63 921 555 0501", isMain: true },
  { id: "con-06-1", customerId: "cus-06", number: "+63 922 555 0601", isMain: true },
];

const CUSTOMER_CONTACTS: CustomerContact[] = CONTACT_SEEDS.map((contact) => ({
  id: contact.id,
  customerId: contact.customerId,
  contactNumber: contact.number,
  isMain: contact.isMain,
  createdAt: CUSTOMER_TIMESTAMP,
  updatedAt: CUSTOMER_TIMESTAMP,
}));

const CUSTOMER_ADDRESSES: CustomerAddress[] = [
  {
    id: "adr-01-1",
    customerId: "cus-01",
    label: "Home",
    line1: "12 Mabini Street",
    line2: "Unit 4",
    city: "Makati",
    region: "Metro Manila",
    postalCode: "1200",
    notes: null,
    isPrimary: true,
    createdAt: CUSTOMER_TIMESTAMP,
    updatedAt: CUSTOMER_TIMESTAMP,
  },
  {
    id: "adr-01-2",
    customerId: "cus-01",
    label: "Office",
    line1: "88 Ayala Avenue",
    line2: null,
    city: "Makati",
    region: "Metro Manila",
    postalCode: "1226",
    notes: "Weekday deliveries before 5pm",
    isPrimary: false,
    createdAt: CUSTOMER_TIMESTAMP,
    updatedAt: CUSTOMER_TIMESTAMP,
  },
  {
    id: "adr-02-1",
    customerId: "cus-02",
    label: "Home",
    line1: "45 Katipunan Road",
    line2: null,
    city: "Quezon City",
    region: "Metro Manila",
    postalCode: "1105",
    notes: null,
    isPrimary: true,
    createdAt: CUSTOMER_TIMESTAMP,
    updatedAt: CUSTOMER_TIMESTAMP,
  },
  {
    id: "adr-03-1",
    customerId: "cus-03",
    label: "Home",
    line1: "7 Ortigas Avenue",
    line2: null,
    city: "Pasig",
    region: "Metro Manila",
    postalCode: "1600",
    notes: null,
    isPrimary: true,
    createdAt: CUSTOMER_TIMESTAMP,
    updatedAt: CUSTOMER_TIMESTAMP,
  },
  {
    id: "adr-04-1",
    customerId: "cus-04",
    label: "Home",
    line1: "23 Buendia Street",
    line2: null,
    city: "Makati",
    region: "Metro Manila",
    postalCode: "1209",
    notes: null,
    isPrimary: true,
    createdAt: CUSTOMER_TIMESTAMP,
    updatedAt: CUSTOMER_TIMESTAMP,
  },
  {
    id: "adr-05-1",
    customerId: "cus-05",
    label: "Home",
    line1: "19 Shaw Boulevard",
    line2: null,
    city: "Mandaluyong",
    region: "Metro Manila",
    postalCode: "1550",
    notes: null,
    isPrimary: true,
    createdAt: CUSTOMER_TIMESTAMP,
    updatedAt: CUSTOMER_TIMESTAMP,
  },
  {
    id: "adr-06-1",
    customerId: "cus-06",
    label: "Home",
    line1: "5 Roxas Boulevard",
    line2: null,
    city: "Pasay",
    region: "Metro Manila",
    postalCode: "1300",
    notes: null,
    isPrimary: true,
    createdAt: CUSTOMER_TIMESTAMP,
    updatedAt: CUSTOMER_TIMESTAMP,
  },
];

const EMPLOYEES: Employee[] = [
  {
    id: "emp-01",
    name: "Maya Cruz",
    role: "Washer",
    phone: "+63 917 555 1001",
    isActive: true,
    createdAt: CUSTOMER_TIMESTAMP,
    updatedAt: CUSTOMER_TIMESTAMP,
    deletedAt: null,
  },
  {
    id: "emp-02",
    name: "Noel Santos",
    role: "Presser",
    phone: "+63 917 555 1002",
    isActive: true,
    createdAt: CUSTOMER_TIMESTAMP,
    updatedAt: CUSTOMER_TIMESTAMP,
    deletedAt: null,
  },
  {
    id: "emp-03",
    name: "Jessa Lim",
    role: "Quality check",
    phone: "+63 917 555 1003",
    isActive: true,
    createdAt: CUSTOMER_TIMESTAMP,
    updatedAt: CUSTOMER_TIMESTAMP,
    deletedAt: null,
  },
  {
    id: "emp-04",
    name: "Paolo Reyes",
    role: "Driver",
    phone: "+63 917 555 1004",
    isActive: true,
    createdAt: CUSTOMER_TIMESTAMP,
    updatedAt: CUSTOMER_TIMESTAMP,
    deletedAt: null,
  },
];

const ORDER_EMPLOYEES: OrderEmployee[] = [
  { id: "oem-01", orderId: "ord-01", employeeId: "emp-01", createdAt: OPENING_DATE },
  { id: "oem-02", orderId: "ord-01", employeeId: "emp-03", createdAt: OPENING_DATE },
  { id: "oem-03", orderId: "ord-02", employeeId: "emp-02", createdAt: OPENING_DATE },
  { id: "oem-04", orderId: "ord-03", employeeId: "emp-01", createdAt: OPENING_DATE },
  { id: "oem-05", orderId: "ord-03", employeeId: "emp-04", createdAt: OPENING_DATE },
];

type TagDefinition = {
  id: string;
  name: string;
  color: string;
};

const TAG_DEFINITIONS: TagDefinition[] = [
  { id: "tag-urgent", name: "Urgent", color: "#b91c1c" },
  { id: "tag-express", name: "Express", color: "#b45309" },
  { id: "tag-fragile", name: "Fragile", color: "#0369a1" },
  { id: "tag-pickup", name: "Pickup", color: "#0f766e" },
];

const TAGS: Tag[] = TAG_DEFINITIONS.map((definition) => ({
  id: definition.id,
  name: definition.name,
  nameKey: definition.name.toLowerCase(),
  color: definition.color,
  createdAt: OPENING_DATE,
  updatedAt: OPENING_DATE,
  deletedAt: null,
}));

const ORDER_TAGS: OrderTag[] = [
  { id: "otg-01-01", orderId: "ord-01", tagId: "tag-pickup", createdAt: OPENING_DATE },
  { id: "otg-02-01", orderId: "ord-02", tagId: "tag-express", createdAt: OPENING_DATE },
  { id: "otg-04-01", orderId: "ord-04", tagId: "tag-urgent", createdAt: OPENING_DATE },
  { id: "otg-05-01", orderId: "ord-05", tagId: "tag-fragile", createdAt: OPENING_DATE },
  { id: "otg-08-01", orderId: "ord-08", tagId: "tag-express", createdAt: OPENING_DATE },
];

const ITEMS: Item[] = ITEM_DEFINITIONS.map((definition) => ({
  id: definition.id,
  sku: definition.sku,
  skuKey: definition.sku,
  name: definition.name,
  description: definition.description,
  unit: definition.unit,
  value: definition.value,
  currency: CURRENCY,
  stockQuantity: definition.opening,
  reorderLevel: definition.reorderLevel,
  isActive: definition.isActive,
  createdAt: OPENING_DATE,
  updatedAt: OPENING_DATE,
  deletedAt: null,
}));

const SERVICES: Service[] = SERVICE_DEFINITIONS.map((definition) => ({
  id: definition.id,
  sku: definition.sku,
  skuKey: definition.sku,
  name: definition.name,
  description: definition.description,
  value: definition.value,
  currency: CURRENCY,
  estimatedMinutes: definition.estimatedMinutes,
  isActive: true,
  createdAt: OPENING_DATE,
  updatedAt: OPENING_DATE,
  deletedAt: null,
}));

const SERVICE_CONSUMABLES: ServiceConsumable[] = SERVICE_DEFINITIONS.flatMap((definition) =>
  definition.recipe.map((row) => ({
    id: `scm-${definition.id}-${row.itemId}`,
    serviceId: definition.id,
    itemId: row.itemId,
    quantity: row.quantity,
    createdAt: OPENING_DATE,
    updatedAt: OPENING_DATE,
  })),
);

const DISCOUNT_VALID_FROM = "2026-01-01T00:00:00.000Z";
const DISCOUNT_VALID_TO = "2027-12-31T23:59:59.000Z";

const DISCOUNTS: Discount[] = [
  {
    id: "dsc-01",
    code: "LAUNCH10",
    codeKey: "LAUNCH10",
    name: "Launch 10% off",
    type: "Percentage",
    amount: null,
    percentage: 10,
    appliesTo: "Order",
    validFrom: DISCOUNT_VALID_FROM,
    validTo: DISCOUNT_VALID_TO,
    usageLimit: null,
    usedCount: 0,
    isActive: true,
    createdAt: OPENING_DATE,
    updatedAt: OPENING_DATE,
    deletedAt: null,
  },
  {
    id: "dsc-02",
    code: "WASH50",
    codeKey: "WASH50",
    name: "₱50 off wash services",
    type: "FixedAmount",
    amount: 5000,
    percentage: null,
    appliesTo: "Service",
    validFrom: DISCOUNT_VALID_FROM,
    validTo: DISCOUNT_VALID_TO,
    usageLimit: null,
    usedCount: 0,
    isActive: true,
    createdAt: OPENING_DATE,
    updatedAt: OPENING_DATE,
    deletedAt: null,
  },
  {
    id: "dsc-03",
    code: "SUPPLY5",
    codeKey: "SUPPLY5",
    name: "5% off supplies",
    type: "Percentage",
    amount: null,
    percentage: 5,
    appliesTo: "Item",
    validFrom: DISCOUNT_VALID_FROM,
    validTo: DISCOUNT_VALID_TO,
    usageLimit: 20,
    usedCount: 0,
    isActive: true,
    createdAt: OPENING_DATE,
    updatedAt: OPENING_DATE,
    deletedAt: null,
  },
];

const DISCOUNT_SERVICES: DiscountService[] = [
  { id: "dsv-02-01", discountId: "dsc-02", serviceId: "svc-01" },
  { id: "dsv-02-02", discountId: "dsc-02", serviceId: "svc-05" },
];

const DISCOUNT_ITEMS: DiscountItem[] = [
  { id: "dit-03-01", discountId: "dsc-03", itemId: "itm-01" },
  { id: "dit-03-02", discountId: "dsc-03", itemId: "itm-02" },
];

type LineSpec = {
  kind: "service" | "item" | "custom";
  id: string;
  count: number;
  status: OrderLineStatus;
  taxRate?: number;
  description?: string;
  unitPrice?: number;
};

type PaymentSpec = {
  method: PaymentMethod;
  fraction: number;
  paidAt: string;
  reference?: string;
};

type RefundSpec = {
  paymentIndex: number;
  fraction: number;
  refundedAt: string;
  reason?: string;
};

type OrderSpec = {
  id: string;
  orderNumber: string;
  customerId: string;
  status: OrderStatus;
  createdAt: string;
  updatedAt?: string;
  confirmedAt?: string;
  fulfilledAt?: string;
  cancelledAt?: string;
  shippingFee?: number;
  allowNegativeStock?: boolean;
  lines: LineSpec[];
  discountIds?: string[];
  payments?: PaymentSpec[];
  refunds?: RefundSpec[];
};

const ORDER_SPECS: OrderSpec[] = [
  {
    id: "ord-01",
    orderNumber: "LND-20261207-0001",
    customerId: "cus-01",
    status: "Draft",
    createdAt: "2026-12-07T08:15:00.000Z",
    lines: [
      { kind: "service", id: "svc-01", count: 2, status: "Received" },
      { kind: "service", id: "svc-03", count: 1, status: "Received" },
      { kind: "item", id: "itm-05", count: 1, status: "Received" },
    ],
    discountIds: ["dsc-01"],
  },
  {
    id: "ord-02",
    orderNumber: "LND-20261206-0001",
    customerId: "cus-02",
    status: "Pending",
    createdAt: "2026-12-06T10:00:00.000Z",
    lines: [
      { kind: "service", id: "svc-01", count: 3, status: "Received" },
      { kind: "service", id: "svc-04", count: 1, status: "Received" },
      { kind: "item", id: "itm-02", count: 2, status: "Received" },
    ],
    discountIds: ["dsc-02"],
    payments: [{ method: "Cash", fraction: 0.4, paidAt: "2026-12-06T10:30:00.000Z" }],
  },
  {
    id: "ord-03",
    orderNumber: "LND-20261205-0001",
    customerId: "cus-03",
    status: "Confirmed",
    createdAt: "2026-12-05T09:10:00.000Z",
    updatedAt: "2026-12-05T11:00:00.000Z",
    confirmedAt: "2026-12-05T11:00:00.000Z",
    lines: [
      { kind: "service", id: "svc-05", count: 2, status: "Received" },
      { kind: "item", id: "itm-01", count: 1, status: "Claimed" },
    ],
  },
  {
    id: "ord-04",
    orderNumber: "LND-20261204-0001",
    customerId: "cus-04",
    status: "Confirmed",
    createdAt: "2026-12-04T08:45:00.000Z",
    updatedAt: "2026-12-04T09:30:00.000Z",
    confirmedAt: "2026-12-04T09:30:00.000Z",
    lines: [
      { kind: "service", id: "svc-01", count: 1, status: "InProgress" },
      { kind: "service", id: "svc-06", count: 1, status: "Received" },
    ],
    discountIds: ["dsc-01"],
  },
  {
    id: "ord-05",
    orderNumber: "LND-20261203-0001",
    customerId: "cus-05",
    status: "Confirmed",
    createdAt: "2026-12-03T10:20:00.000Z",
    updatedAt: "2026-12-03T12:00:00.000Z",
    confirmedAt: "2026-12-03T12:00:00.000Z",
    lines: [
      { kind: "service", id: "svc-02", count: 1, status: "Ready" },
      { kind: "item", id: "itm-01", count: 2, status: "Claimed" },
    ],
    discountIds: ["dsc-03"],
    payments: [{ method: "Card", fraction: 0.5, paidAt: "2026-12-03T12:30:00.000Z", reference: "CARD-8841" }],
  },
  {
    id: "ord-06",
    orderNumber: "LND-20261202-0001",
    customerId: "cus-01",
    status: "Fulfilled",
    createdAt: "2026-12-02T08:30:00.000Z",
    updatedAt: "2026-12-02T17:00:00.000Z",
    confirmedAt: "2026-12-02T09:00:00.000Z",
    fulfilledAt: "2026-12-02T17:00:00.000Z",
    lines: [
      { kind: "service", id: "svc-01", count: 4, status: "Claimed" },
      { kind: "service", id: "svc-03", count: 2, status: "Claimed" },
      { kind: "item", id: "itm-06", count: 4, status: "Claimed" },
    ],
    discountIds: ["dsc-02"],
    payments: [
      { method: "EWallet", fraction: 0.6, paidAt: "2026-12-02T09:15:00.000Z", reference: "GCASH-2201" },
      { method: "Cash", fraction: 0.4, paidAt: "2026-12-02T16:45:00.000Z" },
    ],
  },
  {
    id: "ord-07",
    orderNumber: "LND-20261201-0001",
    customerId: "cus-02",
    status: "Fulfilled",
    createdAt: "2026-12-01T08:00:00.000Z",
    updatedAt: "2026-12-01T18:00:00.000Z",
    confirmedAt: "2026-12-01T10:00:00.000Z",
    fulfilledAt: "2026-12-01T18:00:00.000Z",
    lines: [
      { kind: "service", id: "svc-04", count: 1, status: "Claimed" },
      { kind: "service", id: "svc-07", count: 1, status: "Claimed" },
    ],
    payments: [{ method: "BankTransfer", fraction: 0.5, paidAt: "2026-12-01T10:10:00.000Z", reference: "BPI-5501" }],
  },
  {
    id: "ord-08",
    orderNumber: "LND-20261130-0001",
    customerId: "cus-03",
    status: "Fulfilled",
    createdAt: "2026-11-30T08:00:00.000Z",
    updatedAt: "2026-11-30T16:00:00.000Z",
    confirmedAt: "2026-11-30T08:30:00.000Z",
    fulfilledAt: "2026-11-30T16:00:00.000Z",
    lines: [
      { kind: "service", id: "svc-05", count: 3, status: "Claimed" },
      { kind: "item", id: "itm-08", count: 2, status: "Claimed" },
    ],
    discountIds: ["dsc-01"],
    payments: [{ method: "Card", fraction: 1, paidAt: "2026-11-30T08:40:00.000Z", reference: "CARD-7712" }],
    refunds: [
      {
        paymentIndex: 0,
        fraction: 0.35,
        refundedAt: "2026-12-01T09:00:00.000Z",
        reason: "One item damaged in transit.",
      },
    ],
  },
  {
    id: "ord-09",
    orderNumber: "LND-20261129-0001",
    customerId: "cus-04",
    status: "Cancelled",
    createdAt: "2026-11-29T12:00:00.000Z",
    updatedAt: "2026-11-29T14:00:00.000Z",
    cancelledAt: "2026-11-29T14:00:00.000Z",
    lines: [
      { kind: "service", id: "svc-01", count: 1, status: "Cancelled" },
      { kind: "item", id: "itm-07", count: 1, status: "Cancelled" },
    ],
  },
  {
    id: "ord-10",
    orderNumber: "LND-20261128-0001",
    customerId: "cus-06",
    status: "Refunded",
    createdAt: "2026-11-28T08:00:00.000Z",
    updatedAt: "2026-11-28T15:30:00.000Z",
    confirmedAt: "2026-11-28T09:00:00.000Z",
    fulfilledAt: "2026-11-28T15:00:00.000Z",
    lines: [
      { kind: "service", id: "svc-08", count: 2, status: "Claimed" },
      { kind: "item", id: "itm-02", count: 1, status: "Claimed" },
    ],
    discountIds: ["dsc-01"],
    payments: [{ method: "Cash", fraction: 1, paidAt: "2026-11-28T09:10:00.000Z" }],
    refunds: [
      {
        paymentIndex: 0,
        fraction: 1,
        refundedAt: "2026-11-28T15:20:00.000Z",
        reason: "Service could not be completed as promised.",
      },
    ],
  },
];

type OrderNoteSpec = {
  orderId: string;
  body: string;
  createdAt: string;
};

const ORDER_NOTE_SPECS: OrderNoteSpec[] = [
  {
    orderId: "ord-01",
    body: "Customer will pick up Saturday morning.",
    createdAt: "2026-12-07T08:16:00.000Z",
  },
  {
    orderId: "ord-09",
    body: "Customer cancelled before drop-off.",
    createdAt: "2026-11-29T12:05:00.000Z",
  },
];

function buildSeed() {
  const itemsById = new Map(ITEMS.map((item) => [item.id, item]));
  const servicesById = new Map(SERVICES.map((service) => [service.id, service]));
  const discountsById = new Map(DISCOUNTS.map((discount) => [discount.id, discount]));

  const targetsByDiscount = new Map<string, { serviceIds: Set<string>; itemIds: Set<string> }>();
  for (const discount of DISCOUNTS) {
    targetsByDiscount.set(discount.id, { serviceIds: new Set(), itemIds: new Set() });
  }
  for (const row of DISCOUNT_SERVICES) {
    targetsByDiscount.get(row.discountId)?.serviceIds.add(row.serviceId);
  }
  for (const row of DISCOUNT_ITEMS) {
    targetsByDiscount.get(row.discountId)?.itemIds.add(row.itemId);
  }

  const recipeByService = new Map<string, ServiceConsumable[]>();
  for (const consumable of SERVICE_CONSUMABLES) {
    const list = recipeByService.get(consumable.serviceId);
    if (list) list.push(consumable);
    else recipeByService.set(consumable.serviceId, [consumable]);
  }

  const orders: Order[] = [];
  const orderLines: OrderLine[] = [];
  const orderNotes: OrderNote[] = ORDER_NOTE_SPECS.map((spec, index) => ({
    id: `onote-${String(index + 1).padStart(2, "0")}`,
    orderId: spec.orderId,
    body: spec.body,
    createdAt: spec.createdAt,
    updatedAt: spec.createdAt,
  }));
  const appliedDiscounts: AppliedDiscount[] = [];
  const payments: Payment[] = [];
  const refunds: Refund[] = [];
  const stockMovements: StockMovement[] = [];
  const usedCounts = new Map<string, number>();

  const placedStatuses = new Set<OrderStatus>(["Pending", "Confirmed", "Fulfilled", "Refunded"]);

  for (const spec of ORDER_SPECS) {
    const updatedAt = spec.updatedAt ?? spec.createdAt;
    const placed = placedStatuses.has(spec.status);
    const consumptionAllowed =
      spec.status === "Confirmed" || spec.status === "Fulfilled" || spec.status === "Refunded";

    const lines: OrderLine[] = spec.lines.map((lineSpec, index) => {
      let lineType: OrderLine["lineType"];
      let serviceId: string | undefined;
      let itemId: string | undefined;
      let description: string;
      let unitPriceSnapshot: number;

      if (lineSpec.kind === "service") {
        const service = servicesById.get(lineSpec.id);
        if (!service) throw new Error(`Seed service ${lineSpec.id} is missing.`);
        lineType = "Service";
        serviceId = service.id;
        description = service.name;
        unitPriceSnapshot = service.value;
      } else if (lineSpec.kind === "item") {
        const item = itemsById.get(lineSpec.id);
        if (!item) throw new Error(`Seed item ${lineSpec.id} is missing.`);
        lineType = "Item";
        itemId = item.id;
        description = item.name;
        unitPriceSnapshot = item.value;
      } else {
        lineType = "Custom";
        description = lineSpec.description ?? "Custom charge";
        unitPriceSnapshot = lineSpec.unitPrice ?? 0;
      }

      const taxRate = lineSpec.taxRate ?? DEFAULT_TAX_RATE;
      const gross = unitPriceSnapshot * lineSpec.count;
      const taxAmount = Math.round((gross * taxRate) / 100);

      const line: OrderLine = {
        id: `oln-${spec.id}-${String(index + 1).padStart(2, "0")}`,
        orderId: spec.id,
        lineType,
        description,
        count: lineSpec.count,
        unitPriceSnapshot,
        discountAmount: 0,
        taxRate,
        taxAmount,
        lineTotal: gross + taxAmount,
        currency: CURRENCY,
        status: lineSpec.status,
        consumptionPostedAt:
          lineType === "Service" &&
          consumptionAllowed &&
          (lineSpec.status === "Ready" || lineSpec.status === "Claimed")
            ? updatedAt
            : null,
        createdAt: spec.createdAt,
        updatedAt,
        deletedAt: null,
      };
      if (serviceId) line.serviceId = serviceId;
      if (itemId) line.itemId = itemId;
      return line;
    });

    const appliedForOrder: AppliedDiscount[] = [];
    let remainingPool = lines.reduce((sum, line) => sum + lineNetOf(line), 0);
    for (const discountId of spec.discountIds ?? []) {
      const discount = discountsById.get(discountId);
      if (!discount) throw new Error(`Seed discount ${discountId} is missing.`);
      const targets = targetsByDiscount.get(discount.id) ?? {
        serviceIds: new Set<string>(),
        itemIds: new Set<string>(),
      };
      const base = computeEligibleBase(discount.appliesTo, lines, targets.serviceIds, targets.itemIds);
      const amount = Math.min(remainingPool, computeDiscountAmount(discount, base));
      if (amount <= 0) continue;
      remainingPool -= amount;
      appliedForOrder.push({
        id: `apd-${spec.id}-${discount.id}`,
        discountId: discount.id,
        orderId: spec.id,
        amount,
        currency: CURRENCY,
        appliedAt: spec.createdAt,
        createdAt: spec.createdAt,
      });
    }

    const totals = computeOrderTotals({ shippingFee: spec.shippingFee ?? 0 }, lines, appliedForOrder);
    const order: Order = {
      id: spec.id,
      orderNumber: spec.orderNumber,
      customerId: spec.customerId,
      status: spec.status,
      currency: CURRENCY,
      subtotal: totals.subtotal,
      discountTotal: totals.discountTotal,
      taxTotal: totals.taxTotal,
      shippingFee: spec.shippingFee ?? 0,
      total: totals.total,
      allowNegativeStock: spec.allowNegativeStock ?? false,
      confirmedAt: spec.confirmedAt ?? null,
      fulfilledAt: spec.fulfilledAt ?? null,
      cancelledAt: spec.cancelledAt ?? null,
      createdAt: spec.createdAt,
      updatedAt,
      deletedAt: null,
    };

    orders.push(order);
    orderLines.push(...lines);
    appliedDiscounts.push(...appliedForOrder);

    if (placed) {
      for (const application of appliedForOrder) {
        usedCounts.set(application.discountId, (usedCounts.get(application.discountId) ?? 0) + 1);
      }
    }

    const paymentSpecs = spec.payments ?? [];
    const orderPayments: Payment[] = [];
    const sumFractions = paymentSpecs.reduce((sum, payment) => sum + payment.fraction, 0);
    let allocated = 0;

    paymentSpecs.forEach((paymentSpec, index) => {
      const isLast = index === paymentSpecs.length - 1;
      const amount =
        isLast && Math.abs(sumFractions - 1) < 1e-9
          ? totals.total - allocated
          : Math.round(totals.total * paymentSpec.fraction);
      allocated += amount;

      const payment: Payment = {
        id: `pay-${spec.id}-${index + 1}`,
        orderId: order.id,
        method: paymentSpec.method,
        amount,
        currency: CURRENCY,
        status: "Paid",
        transactionReference: paymentSpec.reference ?? null,
        paidAt: paymentSpec.paidAt,
        createdAt: paymentSpec.paidAt,
        updatedAt: paymentSpec.paidAt,
      };
      orderPayments.push(payment);
      payments.push(payment);
    });

    const refundedByPayment = new Map<string, number>();
    (spec.refunds ?? []).forEach((refundSpec, index) => {
      const payment = orderPayments[refundSpec.paymentIndex];
      if (!payment) throw new Error(`Seed refund for ${spec.id} has no payment.`);
      const amount =
        refundSpec.fraction >= 1
          ? payment.amount
          : Math.round(payment.amount * refundSpec.fraction);
      refunds.push({
        id: `ref-${spec.id}-${index + 1}`,
        paymentId: payment.id,
        orderId: order.id,
        amount,
        reason: refundSpec.reason ?? null,
        status: "Completed",
        refundedAt: refundSpec.refundedAt,
        createdAt: refundSpec.refundedAt,
        updatedAt: refundSpec.refundedAt,
      });
      refundedByPayment.set(payment.id, (refundedByPayment.get(payment.id) ?? 0) + amount);
    });

    for (const payment of orderPayments) {
      const refunded = refundedByPayment.get(payment.id) ?? 0;
      if (refunded >= payment.amount) {
        payment.status = "Refunded";
      } else if (refunded > 0) {
        payment.status = "PartiallyRefunded";
      }
    }

    for (const line of lines) {
      if (line.lineType === "Service" && line.consumptionPostedAt && line.serviceId) {
        const recipe = recipeByService.get(line.serviceId) ?? [];
        for (const consumable of recipe) {
          stockMovements.push({
            id: `stm-${line.id}-${consumable.itemId}`,
            itemId: consumable.itemId,
            orderId: order.id,
            sourceLineId: line.id,
            type: "ServiceConsumption",
            quantity: -roundQuantity(consumable.quantity * line.count),
            allowNegativeOverride: false,
            note: null,
            createdAt: line.consumptionPostedAt,
          });
        }
      }
      if (
        line.lineType === "Item" &&
        line.itemId &&
        line.status === "Claimed" &&
        (spec.status === "Confirmed" ||
          spec.status === "Fulfilled" ||
          spec.status === "Refunded")
      ) {
        stockMovements.push({
          id: `stm-${line.id}-sale`,
          itemId: line.itemId,
          orderId: order.id,
          sourceLineId: line.id,
          type: "Sale",
          quantity: -line.count,
          allowNegativeOverride: false,
          note: null,
          createdAt: line.updatedAt,
        });
      }
    }
  }

  for (const discount of DISCOUNTS) {
    discount.usedCount = usedCounts.get(discount.id) ?? 0;
  }

  for (const definition of ITEM_DEFINITIONS) {
    stockMovements.push({
      id: `stm-opening-${definition.id}`,
      itemId: definition.id,
      type: "Restock",
      quantity: definition.opening,
      allowNegativeOverride: false,
      note: "Opening stock",
      createdAt: OPENING_DATE,
    });
  }

  stockMovements.push(
    {
      id: "stm-adjust-01",
      itemId: "itm-07",
      type: "Adjustment",
      quantity: -5,
      allowNegativeOverride: false,
      note: "Spillage write-off",
      createdAt: "2026-12-01T07:30:00.000Z",
    },
    {
      id: "stm-adjust-02",
      itemId: "itm-04",
      type: "Adjustment",
      quantity: 100,
      allowNegativeOverride: false,
      note: "Supplier count correction",
      createdAt: "2026-12-02T08:10:00.000Z",
    },
  );

  const stockByItem = new Map<string, number>();
  for (const movement of stockMovements) {
    stockByItem.set(
      movement.itemId,
      (stockByItem.get(movement.itemId) ?? 0) + movement.quantity,
    );
  }
  for (const item of ITEMS) {
    item.stockQuantity = roundQuantity(stockByItem.get(item.id) ?? 0);
  }

  stockMovements.sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  return {
    customers: CUSTOMERS,
    customerContacts: CUSTOMER_CONTACTS,
    customerAddresses: CUSTOMER_ADDRESSES,
    services: SERVICES,
    serviceConsumables: SERVICE_CONSUMABLES,
    items: ITEMS,
    employees: EMPLOYEES,
    orderEmployees: ORDER_EMPLOYEES,
    discounts: DISCOUNTS,
    discountServices: DISCOUNT_SERVICES,
    discountItems: DISCOUNT_ITEMS,
    orders,
    orderLines,
    orderNotes,
    appliedDiscounts,
    payments,
    refunds,
    stockMovements,
    tags: TAGS,
    orderTags: ORDER_TAGS,
  };
}

const SEED = buildSeed();

export const SEED_CUSTOMERS = SEED.customers;
export const SEED_CUSTOMER_CONTACTS = SEED.customerContacts;
export const SEED_CUSTOMER_ADDRESSES = SEED.customerAddresses;
export const SEED_SERVICES = SEED.services;
export const SEED_SERVICE_CONSUMABLES = SEED.serviceConsumables;
export const SEED_ITEMS = SEED.items;
export const SEED_EMPLOYEES = SEED.employees;
export const SEED_ORDER_EMPLOYEES = SEED.orderEmployees;
export const SEED_DISCOUNTS = SEED.discounts;
export const SEED_DISCOUNT_SERVICES = SEED.discountServices;
export const SEED_DISCOUNT_ITEMS = SEED.discountItems;
export const SEED_ORDERS = SEED.orders;
export const SEED_ORDER_LINES = SEED.orderLines;
export const SEED_ORDER_NOTES = SEED.orderNotes;
export const SEED_APPLIED_DISCOUNTS = SEED.appliedDiscounts;
export const SEED_PAYMENTS = SEED.payments;
export const SEED_REFUNDS = SEED.refunds;
export const SEED_STOCK_MOVEMENTS = SEED.stockMovements;
export const SEED_TAGS = SEED.tags;
export const SEED_ORDER_TAGS = SEED.orderTags;
