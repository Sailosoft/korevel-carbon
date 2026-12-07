# Add Laundry Service Management Module

## Goal

Build a self-contained laundry management app at `/modules/laundry` that implements
`docs/pm/laundry/LAUNDRY_PROJECT.md`: customers and contacts, services/items catalogs, service
recipes, orders with snapshots and derived totals, discounts, payments/refunds, inventory with a
stock ledger, status transitions, and a read-only dashboard. Offline-first via Dexie, UI via MUI,
routing only in `src/app`.

## Confirmed decisions

- **One app module:** `src/modules/laundry/` with nested feature modules under
  `src/modules/laundry/modules/`. Do not create top-level `src/modules/catalog` (occupied) or
  separate top-level domain modules.
- **Routes:** `src/app/modules/laundry/{feature}`. Features: dashboard (`/`), customers, catalog,
  inventory, orders, orders/[id], discounts, payments.
- **Isolation:** follow Glassglow ERP's strict model. Laundry owns its theme, shell, navigation,
  UI store, helpers, Dexie instance, and seed. No imports from `@/shared` or other app modules.
  The only cross-module edit is one `src/modules/registry.ts` entry.
- **Full screens:** all seven domain areas get first-class UI, including a dedicated order detail
  page for the draft builder, status actions, and payment/refund collection.
- **Money:** single currency `PHP`, stored as integer minor units (centavos). Every monetary
  field keeps the spec name but holds centavos; format with `Intl.NumberFormat`. No mixed currency.
- **Tax:** `DEFAULT_TAX_RATE = 0` module constant; each line has an editable `TaxRate` (0–100),
  snapshotted as `TaxRate`/`TaxAmount` at placement. No tax fields on Service/Item.
- **Units:** no conversion. A recipe quantity is in the item's own `Unit`.
- **Add-ons:** any active item is selectable; no per-service recommendations.
- **Payments:** partial and split payments supported; refunds against a specific payment.
- **Reservations:** derived, not ledger-posted. `Item.StockQuantity` is physical stock; the hold is
  computed from confirmed, unconsumed service lines. Cancelling before consumption simply removes
  the derived hold.
- **Lifecycle:** strict, spec-aligned (details below).
- **Database:** name `laundry`, single schema version 1. This is a mock DB; no migrations. Reset
  by deleting the IndexedDB database and reloading.

## Spec corrections and interpretations

The source document has three internal inconsistencies. Implement these resolutions explicitly.

1. **Totals formula.** `OrderLine.LineTotal` including tax and `Order.Total` adding `TaxTotal`
   would double-count tax; `DiscountTotal` including line discounts would double-count line
   discounts. Use:
   ```text
   lineNet   = round(UnitPriceSnapshot * Count) - LineDiscountAmount
   taxAmount = round(lineNet * TaxRate / 100)
   lineTotal = lineNet + taxAmount                    // display value on the line
   Subtotal  = SUM(lineNet)                           // net, after line discounts, before tax
   TaxTotal  = SUM(taxAmount)
   DiscountTotal = SUM(order-level AppliedDiscount.Amount)
   Total = Subtotal - DiscountTotal + TaxTotal + ShippingFee
   ```
   `lineNet` never goes below 0. Order-level discounts do not change `TaxTotal`.
   `OrderLine.LineTotal` remains the gross line display total.
2. **AppliedDiscount target vs scope.** To avoid mixing order and line totals:
   - `AppliesTo = OrderLine` → one `AppliedDiscount` with `OrderLineId`; amount also writes to
     `OrderLine.DiscountAmount`.
   - `AppliesTo = Order | Service | Item` → `AppliedDiscount` with `OrderId`; the amount is
     computed over all eligible order lines and contributes to `Order.DiscountTotal`.
   - `Order/OrderLine` scopes have no target join rows. `Service`/`Item` scopes require matching
     `DiscountService`/`DiscountItem` rows.
   - Multiple order-level discounts are processed in `AppliedAt` order and each is clamped to the
     remaining eligible net, so discounts cannot exceed the eligible base.
   - At most one application of the same discount per order.
3. **Reservations.** `Reservation`/`Release` remain in the enum but are not written in this
   mockup. Availability used by `InProgress → Ready` is:
   `reserved(item) = SUM(recipe qty × line count)` over service lines in `Confirmed` orders whose
   `ConsumptionPostedAt` is unset and status is not `Cancelled`/`Delivered`.
   For the line being transitioned, require `Item.StockQuantity >= reserved(item)` (its own hold is
   included); otherwise block unless `Order.AllowNegativeStock` is set. A manual `Adjustment`
   movement is the only way to compensate after consumption.
4. **Stock posting idempotency.** Enforce with `ConsumptionPostedAt` plus an existence check on
   `StockMovement` by `[sourceLineId+type]` for service consumption and item sales.
5. **Soft-delete uniqueness.** BR-18 requires uniqueness among non-deleted rows, but Dexie's
   unique index includes soft-deleted rows. Add case-normalized `skuKey`/`codeKey` fields:
   - `Service.skuKey?`, `Item.skuKey?`, `Discount.codeKey?`, indexed `&skuKey`/`&codeKey`.
   - Set from trimmed uppercase SKU/code when present. On soft delete, remove the key property
     (keep the display `Sku`/`Code`), allowing reuse.
   - `Order.OrderNumber` is never reused; keep its unique index and never clear it.
   - Optional keys must be absent, never `null` or `""`.
6. **Item sale stock check.** At `Delivered`, an item line deducts `Count` with a `Sale` movement.
   Block if on-hand is insufficient unless `Order.AllowNegativeStock`; record
   `AllowNegativeOverride` on the movement. No recipe runs for item lines.

## Conventions to follow

- Mirror `src/modules/glassglow-erp`: `db/`, `shared/`, `stores/`, `lib/`, `modules/{feature}/`
  with `types.ts`, `services/`, `hooks/`, `stores/`, `components/`, `index.ts`.
- App routes are thin server wrappers that import only the laundry barrel. Interactive screens are
  `"use client"` components inside the module.
- MUI v9 (`Grid size={{ … }}`), `@mui/x-data-grid`, `dexie-react-hooks`, zustand, and
  `crypto.randomUUID()`. Do not add packages.
- Business logic in `services/` and pure calculators; components stay presentational. Hooks use
  `useLiveQuery`; mutations go through services inside Dexie transactions.
- Timestamps are ISO strings; ids are UUIDs (except deterministic seed ids). Read queries exclude
  rows with `DeletedAt` set unless explicitly resolving history.
- No source comments unless required by surrounding style.
- Next 16 has breaking changes. If `node_modules/next/dist/docs/` exists, read the App Router and
  dynamic-route guides before writing routes. Otherwise mirror the existing route files and use
  the generated `PageProps`/`LayoutProps` types; run `bun run typecheck` (which runs
  `next typegen`).

## Folder map

```text
src/modules/laundry/
├── db/
│   ├── types.ts              # all entities, enums, view/input types
│   ├── indexes.ts            # STORE names
│   ├── schema.ts             # schema v1 + index strings
│   ├── database.ts           # LaundryDB + laundryDb singleton
│   ├── seedData.ts           # deterministic demo rows
│   └── seed.ts               # guarded all-or-nothing seed
├── lib/
│   ├── money.ts              # minor-unit math, PHP formatting, percentage/caps
│   ├── totals.ts             # line/order totals + discount eligibility (pure)
│   ├── validation.ts         # text/number/date/currency/status guards
│   ├── ids.ts                # uuid prefixes + order number generator
│   └── format.ts             # dates, counts, units
├── shared/
│   ├── navigation.ts         # typed sidebar groups + catalog back link
│   └── components/
│       ├── LaundryThemeProvider.tsx
│       ├── LaundryBootstrap.tsx
│       ├── LaundryAppShell.tsx
│       ├── LaundrySidebarContent.tsx
│       ├── LaundrySnackbar.tsx
│       ├── PageHeader.tsx
│       ├── SectionCard.tsx
│       ├── StatCard.tsx
│       ├── FormDialog.tsx
│       ├── ConfirmDialog.tsx
│       ├── EmptyState.tsx
│       └── StatusChip.tsx
├── stores/uiStore.ts         # snackbar queue + persisted sidebar collapse
├── modules/
│   ├── customers/
│   ├── catalog/
│   ├── inventory/
│   ├── discounts/
│   ├── orders/
│   ├── payments/
│   └── dashboard/
├── theme.ts
└── index.ts                  # public barrel
```

Each feature module owns `types.ts`, `services/`, `hooks/`, optional `stores/`, `components/`,
and `index.ts`. Feature modules may import from laundry `db/lib/shared/stores` and from lower-level
laundry features (e.g. orders → catalog hooks), never backwards.

## Dexie schema (version 1)

Store names and indexes:

```ts
export const STORE = {
  customers: "customers",
  customerContacts: "customerContacts",
  services: "services",
  serviceConsumables: "serviceConsumables",
  items: "items",
  orders: "orders",
  orderLines: "orderLines",
  discounts: "discounts",
  discountServices: "discountServices",
  discountItems: "discountItems",
  appliedDiscounts: "appliedDiscounts",
  payments: "payments",
  refunds: "refunds",
  stockMovements: "stockMovements",
} as const;
```

```ts
[STORE.customers]: "id, createdAt"
[STORE.customerContacts]: "id, customerId"
[STORE.services]: "id, &skuKey, isActive, name"
[STORE.serviceConsumables]: "id, serviceId, itemId, &[serviceId+itemId]"
[STORE.items]: "id, &skuKey, isActive, name"
[STORE.orders]: "id, &orderNumber, customerId, status, createdAt, [status+createdAt]"
[STORE.orderLines]: "id, orderId, status, serviceId, itemId, [orderId+status]"
[STORE.discounts]: "id, &codeKey, isActive, appliesTo, [isActive+appliesTo]"
[STORE.discountServices]: "id, discountId, serviceId, &[discountId+serviceId]"
[STORE.discountItems]: "id, discountId, itemId, &[discountId+itemId]"
[STORE.appliedDiscounts]: "id, discountId, orderId, orderLineId"
[STORE.payments]: "id, orderId, status, createdAt"
[STORE.refunds]: "id, paymentId, orderId, status"
[STORE.stockMovements]: "id, itemId, type, orderId, sourceLineId, createdAt, [itemId+createdAt], [sourceLineId+type]"
```

Implement `db/types.ts` from the spec, adding `skuKey`/`codeKey` and keeping money fields as
centavos. `StockMovement` is append-only and has no soft delete. `Payment`/`Refund` have no
`DeletedAt`; deleting an order hides them logically. `CustomerContact` has no `DeletedAt` (contacts
are removed hard while the customer is still editable).

## Core rules to implement

### Money and totals (`lib/money.ts`, `lib/totals.ts`)

- Helpers: `toMinor`, `fromMinor`, `multiplyMoney(unitMinor, count)`,
  `percentageOf(amountMinor, pct)`, `formatMoney`, `clampMoney`.
- `computeLineTotals({ unitPrice, count, taxRate, lineDiscount })` returns
  `{ lineNet, taxAmount, lineTotal }`, rounding to whole centavos.
- `computeOrderTotals(order, lines, appliedDiscounts)` returns
  `{ subtotal, taxTotal, discountTotal, total, lineDiscountTotal }` using the corrected formulas.
- `computeDiscountAmount(discount, eligibleBase)` supports Percentage/FixedAmount, caps at base
  and at `UsageLimit` availability checks; callers enforce date/active/usage separately.
- `computeFinancials(order, payments, refunds)` returns `paidTotal`, `refundedTotal`,
  `outstanding = max(0, Total - (paid - refunded))`.
- Every draft mutation ends with `recalculateOrder(orderId)` inside the same transaction: it
  re-reads lines/applied discounts, drops no-longer-eligible applications, recomputes clamped
  amounts, writes `OrderLine.DiscountAmount`/`LineTotal`, and writes order totals.
- Do not store paid/refunded totals on `Order`; derive them.

### Order numbers (`lib/ids.ts`, `orders/services/orderNumber.ts`)

- Format `LND-YYYYMMDD-NNNN` (e.g. `LND-20261207-0001`).
- Generate inside a `rw` transaction: count today's orders, then loop incrementing the sequence
  until `orders.where("orderNumber").equals(candidate).first()` is undefined. The unique index is
  the final guard; retry once on a uniqueness failure.

### Order lifecycle (`orders/services/orderService.ts`)

- `createDraft(customerId)` → order number, `Status=Draft`, `Currency=PHP`, zero totals,
  `AllowNegativeStock=false`, timestamps.
- Draft-only edits: customer change, shipping fee, add/update/remove line, apply/remove discount.
- `Draft → Pending` (`placeOrder`): customer exists and not deleted, `LineType` shape valid for
  every line, at least one line, all counts > 0, currency PHP, totals recompute without error,
  every applied discount currently valid. On success, increment each `Discount.UsedCount` once.
- `Pending → Confirmed`: set `ConfirmedAt`. Line progress is allowed only when the order is
  `Confirmed`.
- `Confirmed → Fulfilled`: all non-cancelled lines are `Delivered` and at least one line exists;
  set `FulfilledAt`.
- `Cancel` from Draft/Pending/Confirmed: confirm dialog; set `CancelledAt`, set non-delivered
  lines to `Cancelled`. If no stock movement was posted for the order, delete its applied discounts
  and decrement the corresponding `UsedCount`; if anything was posted, keep discounts/usage and
  warn that stock is not restored (manual `Adjustment` required).
- Full refund: if `paidTotal > 0` and `refundedTotal >= paidTotal` and the order is `Fulfilled`
  (or `Confirmed`), set `Status=Refunded`. Partial refunds leave status unchanged.
- No transitions from `Cancelled`/`Refunded`, and none into `Cancelled` from `Fulfilled`/`Refunded`.

### Line lifecycle and stock (`orders/services/lineService.ts`, `inventory/services/stockService.ts`)

- Service line: `Received → InProgress → Ready → Delivered`; `Cancelled` before `Delivered`.
- Item/custom line: standard chain, plus direct `Received → Delivered`. Item lines may use the
  standard chain too.
- `InProgress → Ready` on a service line posts consumption in one transaction over
  `serviceConsumables`, `items`, `stockMovements`, `orderLines`, `orders`:
  1. No-op if `ConsumptionPostedAt` is set or a `ServiceConsumption` movement already exists for
     the line.
  2. Compute required per item from the recipe × line count.
  3. Derive `reserved` per item from confirmed unconsumed service lines (including this line).
  4. Block if any `Item.StockQuantity < reserved` and `AllowNegativeStock` is false.
  5. Decrement each `Item.StockQuantity`, write negative `ServiceConsumption` movements with
     `SourceLineId`, `OrderId`, and `AllowNegativeOverride` when the override was used.
  6. Set `ConsumptionPostedAt` and line status timestamps.
  Note: if a service has no recipe, there is nothing to post and no stock block.
- `Delivered` on an item line posts a negative `Sale` movement once, with the same availability
  check/override and source-line idempotency. It never posts service consumption.
- `Delivered` on service/custom lines only changes status.
- `Adjustment`/`Restock` are separate inventory actions; adjustments may be negative with a
  warning and always write a movement and update the cached balance.
- Derived holds need no cleanup on cancellation; they simply stop counting once the order/line is
  cancelled or consumption is posted.

### Discount rules (`discounts/services/discountService.ts`)

- Valid when `IsActive`, `ValidFrom <= now <= ValidTo`, and
  `UsageLimit == null || UsedCount < UsageLimit`.
- Scope targets: `Order`/`OrderLine` none; `Service` needs ≥1 `DiscountService` row; `Item`
  needs ≥1 `DiscountItem` row.
- Applying in draft writes `AppliedDiscount` with `AppliedAt` and the computed/clamped `Amount`.
- On any draft line change, recalculate and clamp/drop applications whose eligible base is zero or
  whose discount became invalid.
- `UsedCount` increments only on `Draft → Pending`; decrements only when a pre-stock cancellation
  deletes the applications. Never hand-edit `UsedCount`.

### Payments and refunds (`payments/services/paymentService.ts`)

- Payments allowed on `Pending`/`Confirmed`/`Fulfilled` (not Draft/Cancelled/Refunded).
- Record as `Status=Paid`, `PaidAt=now`, method, optional reference; block `Amount <= 0` and
  `Amount > outstanding` (no overpayment in the mockup).
- Refund dialog selects a payment, amount `> 0` and `<= payment.Amount - alreadyRefunded`; create
  `Refund` as `Completed` (the enum remains for completeness), set `RefundedAt`; update the
  payment to `PartiallyRefunded`/`Refunded`.
- After a refund, re-evaluate the order status rule for full refunds.

## Feature modules and screens

| Feature | Route | Screens and key actions |
| --- | --- | --- |
| dashboard | `/modules/laundry` | KPI cards (orders today, collected today, outstanding, low-stock count, active status counts), recent orders, low-stock table, quick links. Read-only live queries. |
| customers | `/modules/laundry/customers` | Searchable customer table; create/edit dialog (name + contacts). Contacts editor: add/remove, phone, main star; first contact auto-main; setting main clears previous in a transaction; deleting main promotes the first remaining contact. Soft delete customer with warning that orders remain; deleted customers are hidden from selectors but order detail resolves their name by id. Allow zero contacts with a warning. |
| catalog | `/modules/laundry/catalog` | Tabs: Services and Items. Services table (SKU, name, price, duration, active, consumables count) + dialog with CRUD and recipe editor (`Item` select, quantity, unique per service/item). Items table (SKU, name, unit, price, stock, reorder, active) + dialog with CRUD and optional initial stock that writes a `Restock` movement. Archive = soft delete; active toggle controls sellability. SKU uniqueness is case-insensitive and reusable after archive. |
| inventory | `/modules/laundry/inventory` | Tabs: Stock, Movements, Recipes. Stock table shows on-hand, derived reserved, available, reorder level, low-stock chip, and Restock/Adjust actions. Movements table filters by item/type/date. Recipes view lists each service's consumables and which items they use. |
| discounts | `/modules/laundry/discounts` | Table (code, name, type, scope, validity, usage, active) + create/edit dialog. Percentage 0–100 or fixed amount > 0; scope target multiselect for Service/Item; date range; usage limit. `UsedCount` read-only. Soft delete/archive. |
| orders | `/modules/laundry/orders` | Filtered list (search order number/customer, status) with totals, paid, outstanding, created date. New order dialog picks a customer, creates a Draft, and navigates to the detail page. Draft/cancelled-only delete action (soft delete, confirm). |
| orders | `/modules/laundry/orders/[id]` | Header (order number, customer, status chip, dates), status actions, line table, totals panel, discounts panel, payments/refunds panel. Draft: add service/item/custom line dialogs, edit count/tax/shipping, remove lines, apply/remove discounts. Placed: read-only lines; line progress controls; confirm/fulfill/cancel; collect payment; refund per payment. Show consumption-posted indicators. |
| payments | `/modules/laundry/payments` | Read-only finance ledger of all payments and refunds with totals and order links. Collection/refund happens on order detail. |

Order detail line table columns: type, description, count, unit price, line discount, tax, line
total, status, actions. Totals panel shows Subtotal, line discounts (derived), order DiscountTotal,
TaxTotal, ShippingFee, Total, Paid, Refunded, Outstanding.

## Implementation steps

### 1. Scaffold the module and shell

1. Create `src/modules/laundry/theme.ts` with a laundry-specific MUI theme (teal primary, neutral
   surfaces, rounded panels, DataGrid overrides) and a `PANEL_SX` export.
2. Create `shared/components`: theme provider, snackbar, app shell + sidebar (desktop collapsible
   drawer, mobile temporary drawer, catalog back link), page header, section card, stat card,
   form dialog, confirm dialog, empty state, status chip.
3. Create `stores/uiStore.ts` with persisted sidebar collapse and a snackbar queue, mirroring
   Glassglow but inside the laundry module.
4. Create `shared/navigation.ts` groups: Overview (Dashboard), Operations (Orders, Customers),
   Catalog (Catalog), Stock (Inventory), Pricing (Discounts), Finance (Payments). Type `href` as
   Next `Route`.
5. Create `shared/components/LaundryBootstrap.tsx` that calls the seed once on mount.
6. Create `src/app/modules/laundry/layout.tsx` (metadata, theme provider, bootstrap, app shell)
   and route pages under `src/app/modules/laundry/`.

### 2. Database layer

1. Add `db/types.ts` for every spec entity/enum plus `skuKey`/`codeKey` and input/filter types.
2. Add `db/indexes.ts`, `db/schema.ts` (version 1), and `db/database.ts` with
   `LaundryDB extends Dexie` and `laundryDb`.
3. Add `db/seed.ts` with an in-flight promise, all-or-nothing check (customers, services, items,
   orders), and one `rw` transaction. Add `db/seedData.ts` last (step 12).
4. Export the database and types from the module barrel.

### 3. Shared helpers

1. `lib/money.ts`: minor-unit conversion, rounding, percentages, caps, PHP formatting.
2. `lib/totals.ts`: line/order totals, eligible bases, discount clamping, financials, reservation
   computation inputs.
3. `lib/validation.ts`: trimmed required text, positive numbers, percentage 0–100, date range,
   currency = PHP, allowed status transitions.
4. `lib/format.ts`: dates, counts, units, relative labels.
5. `lib/ids.ts`: prefixed UUIDs and the order-number generator.

### 4. Customers

1. Types: `CustomerInput`, `ContactInput`, filters.
2. `customerService.ts`: save customer + contacts in one transaction; enforce `isMain` rule
   (clear previous main, auto-main first, promote on main delete); soft delete customer; uniqueness
   not required.
3. `customerStats.ts`: search/filter/sort, contact main lookup.
4. Hooks: live customers, contacts by customer, options for order/customer selects (exclude
   deleted).
5. Components: `CustomersPage`, toolbar, table, `CustomerDialog` with contacts editor,
   `DeleteCustomerDialog`.
6. Export from feature barrel and route page.

### 5. Catalog (services and items)

1. Types: `ServiceInput`, `ItemInput`, consumable input, filters.
2. `serviceService.ts`: CRUD, SKU normalization/unique check excluding self, active toggle, soft
   delete (clear `skuKey`), recipe replace in a transaction with unique `(ServiceId, ItemId)` and
   quantity > 0. Only active items can be added to recipes.
3. `itemService.ts`: CRUD, unit, price, reorder level, SKU rules, optional initial stock that
   writes a `Restock` movement, active toggle, soft delete (clear `skuKey`; warn if stock exists).
   Archived items cannot be sold or consumed.
4. `catalogStats.ts`: search/filter/sort, consumable counts, recipe item coverage.
5. Hooks: active services/items, all services/items, service by id, options.
6. Components: catalog page with Services/Items tabs, toolbars, tables, service dialog with recipe
   editor, item dialog, delete/archive dialogs.
7. Routes: `/catalog` (tabs are local state).

### 6. Inventory

1. `stockService.ts`: `restock`, `adjust`, `computeReservedByItem`, `postServiceConsumption`,
   `postItemSale`, stock balance updates and movement writes; all in transactions.
2. `stockStats.ts`: on-hand/reserved/available rows, low-stock detection, movement filtering.
3. Hooks: stock rows, movements, reserved map, low-stock list.
4. Components: inventory page tabs (Stock, Movements, Recipes), stock table, adjustment dialogs,
   movement table, recipe overview.
5. Route: `/inventory`.

### 7. Discounts

1. Types: `DiscountInput`, scope targets, filters.
2. `discountService.ts`: CRUD, code normalization/unique non-deleted, validation of type/amount/
   percentage/scope/date/usage, target joins replace in a transaction, soft delete (clear
   `codeKey`).
3. `discountStats.ts`: eligibility, search/filter, used/limit labels, target label lookup.
4. Hooks: all discounts, active valid discounts, options for order builder.
5. Components: discounts page, table, toolbar, dialog with conditional fields and target
   multiselects, archive dialog.
6. Route: `/discounts`.

### 8. Orders

1. Types: `OrderInput`, `OrderLineInput`, filters, detail view models.
2. `orderNumber.ts`: generator described above.
3. `orderTotalsService.ts`: `recalculateOrder` (transaction), eligibility/drop stale discounts,
   `getOrderFinancials`.
4. `orderService.ts`: draft create/edit/place/confirm/fulfill/cancel, soft delete (Draft/Cancelled
   only), all validation and status guards.
5. `lineService.ts`: add/update/remove draft lines with BR-2 shape and price/description snapshots;
   `transitionLine` with allowed transitions and posting hooks.
6. Hooks: order list with customer names and financials, order detail (order + lines + discounts +
   payments + refunds), active discounts.
7. Components: orders page/list/toolbar/new-order dialog; order detail with header, status
   actions, lines table + line dialogs, totals panel, discounts panel, payments panel, refund
   dialog, cancel/fulfill confirmations.
8. Routes: `/orders`, `/orders/[id]` (await params in the server wrapper, pass `orderId` to the
   client component).

### 9. Payments

1. Types: `PaymentInput`, `RefundInput`, filters.
2. `paymentService.ts`: record payment, refund, payment status recalculation, order status
   re-evaluation, validations.
3. Hooks: payments for an order, global ledger, refunds for a payment, financial summary.
4. Components: payment dialog, refund dialog, payments/refunds table, balance card.
5. Route: `/payments` (read-only ledger).

### 10. Dashboard

1. `dashboardStats.ts`: today's orders, collected today (payments minus completed refunds), open
   outstanding, status counts, low-stock count, recent orders, recent movements.
2. Hooks aggregate live queries.
3. Components: KPI grid, recent orders, low-stock table, quick links.
4. Route: `/modules/laundry` landing page.

### 11. Routing, navigation, registry

1. Add all `src/app/modules/laundry/{feature}/page.tsx` wrappers and the layout.
2. Add the module barrel exports used by routes and the layout.
3. Add `src/modules/registry.ts` entry:
   `{ id: "laundry", name: "Laundry Ops", description: "Offline-first laundry orders, catalog, stock, and payments.", href: "/modules/laundry", status: "available" }`.
4. Do not modify catalog visuals; the app catalog has a fallback glyph/monogram.

### 12. Demo seed data

- Deterministic ids (`cus-…`, `con-…`, `svc-…`, `itm-…`, `ord-…`, `oln-…`, `dsc-…`, `pay-…`,
  `ref-…`, `stm-…`) and fixed ISO timestamps.
- Seed 6 customers with contacts (one main each), 8 services (with recipes), 8 items across
  units with stock, 3 discounts (percentage/fixed, different scopes), and 10 orders spanning
  Draft/Pending/Confirmed/Fulfilled/Cancelled/Refunded.
- Include partial and split payments, one partial refund, one fully refunded order, and stock
  movements that exactly reconcile `Item.StockQuantity` (including service consumption and item
  sales). Derive order totals with `lib/totals.ts` rather than hardcoding inconsistent numbers.
- Seed only when the core tables are empty; wrap in one transaction; guard StrictMode/multiple
  mounts with a shared in-flight promise.

## Failure modes and edge cases

- **Double posting:** rapid status clicks or re-renders must not double-deduct. Use the transaction
  idempotency checks and disable action buttons while a mutation is in flight.
- **Insufficient stock:** blocked with the exact item and shortage; the override path must set
  `AllowNegativeOverride` and allow a negative cached balance.
- **Cancellation after consumption:** never auto-restore; show the manual-adjustment instruction.
- **Discount limits/races:** validate and increment `UsedCount` in the Pending transaction; reject
  when another order consumed the last use.
- **Order number races:** transaction + unique index + retry once.
- **Optional unique keys:** omit `skuKey`/`codeKey` when empty; never store `null`/`""`.
- **Soft-deleted references:** order detail resolves a deleted customer's name; deleted items/
  services remain visible on historical lines via snapshots; selectors exclude them.
- **Draft recalculation:** removing a line or changing its count invalidates order-level discount
  bases; recalculate, clamp, and drop zero-base applications immediately.
- **Floating point:** never multiply/divide pesos as floats; use centavos and rounded helpers.
- **Loading states:** `useLiveQuery` returns `undefined`; show skeletons/progress, never treat as
  empty.
- **StrictMode seeding:** the in-flight promise prevents duplicate seed writes.
- **Next 16 params/typed routes:** dynamic order pages await `params`; dynamic links cast to
  `Route` where required; run `next typegen` via typecheck.
- **Hydration:** theme/bootstrap/interactive screens are client components; keep server route
  wrappers free of browser APIs.

## Validation plan

1. `bun run typecheck`
2. `bun run lint`
3. `bun run build`
4. Manual scenarios in `bun run dev` (port 4020), fresh database:
   - Customer: create with two contacts, switch main, delete main and confirm promotion; delete a
     customer and confirm existing orders still render the name.
   - Catalog: create service/item with and without SKU; duplicate SKU rejected case-insensitively;
     archive then reuse the SKU; add recipe rows and confirm duplicate item is rejected.
   - Orders: create draft, add service/item/custom lines, verify snapshots and BR-2 shape checks;
     zero-line draft cannot be placed; change catalog prices later and confirm the placed order is
     unchanged.
   - Stock: confirm order, move a service line InProgress → Ready and verify exact recipe deduction
     and one negative movement; repeat the action and verify no double post; force low stock and
     confirm the block, then use the override; cancel before Ready and verify no movement; cancel
     after Ready and verify stock stays deducted.
   - Add-ons: item line Delivered deducts once with a `Sale` movement and never triggers a recipe;
     insufficient stock blocks unless overridden.
   - Discounts: percentage and fixed, order and line scopes, validity window, usage limit;
     `UsedCount` increments at Pending; cancel-before-stock rolls it back; totals match the
     corrected formula.
   - Payments: partial and split payments, outstanding balance, overpayment blocked; refund caps;
     PartiallyRefunded/Refunded statuses; full refund sets the order Refunded.
   - Statuses: every allowed transition works and every disallowed transition is blocked; Fulfilled
     requires all remaining lines Delivered.
   - Soft deletes: deleted orders disappear from lists and hide children; deleted items retain
     historical movements and cannot be selected.
   - Dashboard cards and lists match the underlying tables; reset IndexedDB and confirm reseeding.

## Out of scope

Real payment gateways, multi-branch/multi-tenant, warehouse accounting, staff scheduling/booking,
supplier purchase orders, analytics beyond the dashboard, currency conversion, recipe unit
conversion, per-service recommended add-ons, and database migrations (mock schema v1).

Implementation requires source edits and mutating commands; switch to an implementation-capable
agent to execute this plan.
