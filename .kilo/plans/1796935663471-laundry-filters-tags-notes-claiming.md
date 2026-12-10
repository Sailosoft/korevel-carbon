# Laundry: Multi-Filter, Service-Only Fulfillment, Notes, Tags, Claimed Status

## Goal

Implement five related changes in `src/modules/laundry`:

1. Add composable filters to Orders and Fulfillment: status, customer, employee(s), order date, tags, plus practical extras.
2. Make Service lines the only fulfillable lines. Item and Custom lines are non-fulfillable add-ons/charges and do not gate order completion.
3. Add a chronological, editable order-note log.
4. Add tag records, order-tag links, tag management, and tag filtering.
5. Rename the line status `Delivered` to `Claimed`. Keep the order status `Fulfilled`.

## Confirmed Decisions

- Order status vocabulary stays: `Draft`, `Pending`, `Confirmed`, `Fulfilled`, `Cancelled`, `Refunded`.
- Line status `Delivered` becomes `Claimed` (persisted value), with a Dexie v3 migration.
- Item and Custom lines auto-become `Claimed` when the order is confirmed.
  - Item lines post a `Sale` stock movement at confirmation.
  - Custom lines only become `Claimed`; no stock effect.
  - Neither Item nor Custom lines appear in Fulfillment or gate order fulfillment.
- Service lines progress `Received -> InProgress -> Ready -> Claimed`.
- Order fulfillment requires every non-cancelled Service line to be `Claimed`. An order with zero Service lines may be fulfilled (nothing to fulfill).
- Filters use a `Filters (n)` dialog plus removable active-filter chips. Search stays always visible.
- Date filter uses the order's `createdAt` with presets `Today`, `Last 7 days`, `Last 30 days`, and `Custom`.
- Tags are global records plus an OrderTag join table. Tags are archived (soft-deleted), not hard-deleted.
- Notes are chronological `OrderNote` records, editable and deletable, with timestamps. No author field.
- Existing browser data migrates fully: `Delivered -> Claimed`, legacy `order.notes` become note records, and Confirmed non-service lines are auto-claimed with missing item sales posted.

---

## 1. Data Model

### `src/modules/laundry/db/types.ts`

- Change:
  ```ts
  export type OrderLineStatus = "Received" | "InProgress" | "Ready" | "Claimed" | "Cancelled";
  ```
- Remove `notes: string | null` from `Order`.
- Add:
  ```ts
  export interface Tag {
    id: string;
    name: string;
    nameKey: string;
    color: string;
    createdAt: string;
    updatedAt: string;
    deletedAt: string | null;
  }

  export interface OrderTag {
    id: string;
    orderId: string;
    tagId: string;
    createdAt: string;
  }

  export interface OrderNote {
    id: string;
    orderId: string;
    body: string;
    createdAt: string;
    updatedAt: string;
  }
  ```
- Extend `OrderEventType` with:
  ```ts
  | "NoteAdded"
  | "NoteUpdated"
  | "NoteRemoved"
  | "TagsChanged"
  ```
- Keep `Order.fulfilledAt` and `OrderEventType.OrderFulfilled` unchanged.

### `src/modules/laundry/db/indexes.ts`

Add store names:

```ts
tags: "tags",
orderTags: "orderTags",
orderNotes: "orderNotes",
```

### `src/modules/laundry/db/schema.ts`

- Keep a snapshot of the current v2 schema as `SCHEMA_V2`.
- Set `SCHEMA_VERSION = 3`.
- Add to v3 `SCHEMA`:
  ```ts
  [STORE.tags]: "id, &nameKey, name, deletedAt",
  [STORE.orderTags]: "id, orderId, tagId, &[orderId+tagId], [tagId+orderId]",
  [STORE.orderNotes]: "id, orderId, createdAt, [orderId+createdAt]",
  ```

### `src/modules/laundry/db/database.ts`

- Add typed tables:
  ```ts
  tags!: EntityTable<Tag, "id">;
  orderTags!: EntityTable<OrderTag, "id">;
  orderNotes!: EntityTable<OrderNote, "id">;
  ```
- Register versions:
  ```ts
  this.version(2).stores(SCHEMA_V2);
  this.version(3).stores(SCHEMA).upgrade(migrateV2ToV3);
  ```
- Implement `migrateV2ToV3(tx)`:
  1. Map `orderLines.status` `Delivered -> Claimed`.
  2. For each order with legacy `notes`, insert an `OrderNote` using `order.updatedAt` (fallback `createdAt`) as the timestamp, then remove the `notes` property from the order record.
  3. For each order whose status is `Confirmed`:
     - Non-service lines not already `Cancelled`/`Claimed` become `Claimed`.
     - For Item lines, if no `stockMovements` record exists with `sourceLineId = line.id` and `type = "Sale"`:
       - Decrement the item's `stockQuantity` by `line.count`.
       - Insert a `Sale` movement with `quantity: -line.count`, `allowNegativeOverride: true` when stock would go below zero.
       - This keeps the upgrade from failing on low stock; normal confirmation still enforces stock rules.
  4. Do not duplicate movements that already exist.
  5. Use only `tx.table(...)` inside the upgrade callback.

### `src/modules/laundry/lib/ids.ts`

Add prefixes:

```ts
tag: "tag",
orderTag: "otg",
orderNote: "onote",
```

---

## 2. Seed Data

### `src/modules/laundry/db/seedData.ts`

- Import and use the new types.
- Replace `OrderSpec.notes` with seed note records:
  - Add `SEED_ORDER_NOTES: OrderNote[]`.
  - Convert existing `notes` strings on `ord-01` and `ord-09` into note records.
  - Remove `notes` from the built `Order`.
- Add `SEED_TAGS: Tag[]` with a small palette, for example:
  - `urgent` (`#b91c1c`)
  - `express` (`#b45309`)
  - `fragile` (`#0369a1`)
  - `pickup` (`#0f766e`)
- Add `SEED_ORDER_TAGS: OrderTag[]` attaching a few tags to seeded orders.
- Update line statuses:
  - Every `Delivered` becomes `Claimed`.
  - Item/Custom lines on `Confirmed`, `Fulfilled`, and `Refunded` orders become `Claimed` (they auto-claim at confirmation).
  - Service consumption timestamp condition becomes `status === "Ready" || status === "Claimed"`.
- Item `Sale` movement seed condition becomes `line.lineType === "Item" && line.status === "Claimed"` and only when the order is confirmed/fulfilled/refunded.
- Keep stock totals recomputed from movements.
- Export the new arrays.

### `src/modules/laundry/db/seed.ts`

- Add `tags`, `orderTags`, `orderNotes` to the transaction and `bulkPut` calls.

---

## 3. Service-Only Fulfillment and Claimed Lines

### `src/modules/laundry/modules/orders/types.ts`

- `LINE_STATUS_LABEL.Delivered` -> `Claimed`.
- `LINE_STATUS_OPTIONS` uses `Claimed`.
- `nextLineStatus`:
  - Return `null` for `Claimed` and `Cancelled`.
  - Return `null` for `Item` and `Custom` lines.
  - Only Service lines progress `Received -> InProgress -> Ready -> Claimed`.
- Add helpers:
  ```ts
  export function isFulfillableLine(line: Pick<OrderLine, "lineType">): boolean {
    return line.lineType === "Service";
  }
  ```

### `src/modules/laundry/modules/orders/services/lineService.ts`

- Remove `completeItemLine` import.
- `assertTransition`: reject non-Service lines; terminal statuses are `Claimed` and `Cancelled`.
- `transitionLine`:
  - Only Service lines can transition.
  - `Service` + `Ready` continues to call `completeServiceLine`.
  - `Service` + `Claimed` is a normal line update.
  - Non-Service transitions throw a clear error.
- `cancelOrder` and other line guards treat `Claimed` as terminal.

### `src/modules/laundry/modules/inventory/services/stockService.ts`

- Update all `Delivered` checks to `Claimed`.
- Remove `completeItemLine`.
- Add an internal helper used by confirmation:
  ```ts
  export async function postItemSaleWithin(
    line: OrderLine,
    order: Order,
    now: string,
  ): Promise<void>
  ```
  - Idempotent: checks `[sourceLineId+type]` for `Sale`.
  - Applies existing stock-shortage and `allowNegativeStock` rules.
- Update `computeReservedMap`: terminal service status check is `Cancelled` or `Claimed`.
- Update `completeServiceLine` early-return status checks to `Ready`/`Claimed`.
- Update `src/modules/laundry/modules/inventory/index.ts` exports after removing `completeItemLine`.

### `src/modules/laundry/modules/orders/services/orderService.ts`

- `confirmOrder` transaction includes `orders`, `orderLines`, `items`, and `stockMovements`.
  - Verify `Pending`.
  - Set order `Confirmed` and `confirmedAt`.
  - For each active non-service line:
    - Set `status: "Claimed"`.
    - For Item lines, call `postItemSaleWithin`.
  - Record `OrderConfirmed` after the transaction, plus a concise add-on message when non-service lines were claimed.
- `fulfillOrder`:
  - Load active lines.
  - Consider only `lineType === "Service"` and `status !== "Cancelled"`.
  - Require every such line to be `Claimed`.
  - Do not require Item/Custom lines to be delivered/claimed.
- `updateOrderHeader`:
  - Remove `notes` handling.
  - Keep Draft-only restriction for customer/shipping/negative-stock fields.

### `src/modules/laundry/modules/orders/components/OrderLinesTable.tsx`

- Replace `Delivered`/`Deliver` with `Claimed`/`Mark claimed`.
- Status column:
  - Service: existing `LineStatusChip`.
  - Item: a neutral chip labelled `Add-on`.
  - Custom: a neutral chip labelled `Charge`.
- Actions:
  - Only Service lines get advance/cancel actions.
  - Item/Custom lines show no fulfillment actions.
- Keep invoice/total behavior unchanged.

### `src/modules/laundry/modules/orders/components/OrderDetailPage.tsx`

- `pendingLines` -> `pendingServiceLines` using `isFulfillableLine`.
- `canFulfill` is true when status is `Confirmed` and no pending Service lines remain.
- Update cancel-confirmation copy from "not delivered" to "not claimed".
- Keep the `Fulfilled` order label and `fulfilledAt` display as-is.

### `src/modules/laundry/modules/fulfillment/hooks/useFulfillment.ts`

- Include only non-deleted Service lines.
- Skip `Claimed` and `Cancelled` lines.
- Attach tags to each row (see filter section).

### `src/modules/laundry/modules/fulfillment/types.ts`

- Keep `FULFILLMENT_STATUSES` as `Received`, `InProgress`, `Ready`.
- Extend `FulfillmentRow` with `tags: Tag[]`.

### `src/modules/laundry/modules/fulfillment/components/LineStatusDialog.tsx`

- `allowedTargets` uses the updated `nextLineStatus`; non-service lines have no targets.
- `Cancelled` target remains available for Service lines that are not terminal.

### `src/modules/laundry/modules/orders/components/OrderChips.tsx`

- `LINE_TONE.Claimed` replaces `Delivered`; use `success`.

### Stroke inventory/dashboard checks

- Update any remaining `Delivered` reference with grep after the change.
- `src/modules/laundry/modules/orders/components/OrderPaymentsPanel.tsx` and payment service keep `Fulfilled` unchanged.

---

## 4. Multi-Filter (Orders + Fulfillment)

### Shared date utilities

Create `src/modules/laundry/lib/dateRange.ts`:

```ts
export type DatePreset = "all" | "today" | "7d" | "30d" | "custom";

export type DateRangeValue = {
  preset: DatePreset;
  from: string | null; // YYYY-MM-DD
  to: string | null;   // YYYY-MM-DD
};

export function createDateRange(): DateRangeValue;
export function resolveDateRange(
  value: DateRangeValue,
  now?: Date,
): { fromKey: string; toKey: string } | null;
export function isWithinDateRange(iso: string, range: { fromKey: string; toKey: string } | null): boolean;
```

- Use local calendar keys, not UTC slicing.
- `toKey` is inclusive.
- Presets: `today`, last 7 days including today, last 30 days including today.

Create `src/modules/laundry/shared/components/DateRangeField.tsx`:
- `ToggleButtonGroup` for presets.
- Two native `<TextField type="date">` inputs shown for Custom.
- No new date-picker dependency (`@mui/x-date-pickers` is not installed).

Create `src/modules/laundry/shared/components/ActiveFilterChips.tsx`:
- Takes a list of active chips `{ key, label, onRemove }`.
- Renders removable MUI chips and a `Clear all` action.
- Used by both pages.

### Orders filters

Extend `OrderFilters` in `src/modules/laundry/modules/orders/types.ts`:

```ts
export type OrderPaymentState = "any" | "outstanding" | "paid";

export type OrderFilters = {
  search: string;
  statuses: OrderStatus[];
  customerId: string | null;
  employeeIds: string[];
  tagIds: string[];
  date: DateRangeValue;
  paymentState: OrderPaymentState;
};
```

- Add `createDefaultOrderFilters()`.
- Extend `OrderListRow` with:
  ```ts
  employees: Employee[];
  tags: Tag[];
  ```
- Update `useOrderListRows` in `src/modules/laundry/modules/orders/hooks/useOrders.ts` to load `employees`, `orderEmployees`, `tags`, and `orderTags` and attach them to each row.

Create `src/modules/laundry/modules/orders/services/orderFilters.ts`:

```ts
export function filterOrderListRows(
  rows: OrderListRow[],
  filters: OrderFilters,
): OrderListRow[];
```

Matching rules:
- `statuses`: empty means all; otherwise include matching status.
- `customerId`: exact order customer.
- `employeeIds`: any selected employee assigned to the order.
- `tagIds`: any selected tag attached to the order.
- `date`: filter on `order.createdAt`.
- `paymentState`:
  - `outstanding`: `row.outstanding > 0`
  - `paid`: `row.outstanding <= 0`
- Search: order number or customer name, case-insensitive.

Create `src/modules/laundry/modules/orders/components/OrderFilterDialog.tsx`:
- MUI `Dialog`/`FormDialog`.
- Fields:
  - Status multi-select
  - Customer single Autocomplete (clearable)
  - Employees multi Autocomplete
  - Tags multi Autocomplete from active tags
  - Date presets + custom range
  - Payment state select
- Buttons: Reset, Cancel, Apply filters.
- Local draft state; only commit on Apply.

Update `OrdersToolbar`:
- Keep Search.
- Add `Filters` button with active-filter count badge.
- Add `Manage tags` action.
- Keep `New order`.

Update `OrdersPage`:
- State: `filters`, `filterOpen`, `tagManagerOpen`.
- Debounce only `filters.search`.
- Use `filterOrderListRows`.
- Render active filter chips below the toolbar.
- Count text shows filtered vs total.
- Keep existing dialogs.

Update `OrdersTable`:
- Add a `Tags` column with `TagChips`, hidden below `md`.
- Show tag chips in the mobile card.
- Existing columns remain.

### Fulfillment filters

Extend `FulfillmentFilters` in `src/modules/laundry/modules/fulfillment/types.ts`:

```ts
export type FulfillmentFilters = {
  search: string;
  statuses: OrderLineStatus[];
  customerId: string | null;
  employeeIds: string[];
  tagIds: string[];
  date: DateRangeValue;
  unassignedOnly: boolean;
};
```

- Add `createDefaultFulfillmentFilters()`.
- `useFulfillmentRows` loads `tags`/`orderTags` and attaches tags to rows.

Create `src/modules/laundry/modules/fulfillment/services/fulfillmentFilters.ts`:
- Same matching semantics as Orders.
- `unassignedOnly`: `row.employees.length === 0`.
- Search: order number, customer name, or Service line description.
- Date: `row.order.createdAt`.

Create `src/modules/laundry/modules/fulfillment/components/FulfillmentFilterDialog.tsx`:
- Fields: Customer, Employees, Line status, Tags, Date range, Unassigned toggle.
- No order-status filter because the page is already scoped to Confirmed orders.

Update `FulfillmentToolbar`:
- Keep Search.
- Replace inline Employee/Status selects with `Filters (n)`.
- Keep existing behavior otherwise.

Update `FulfillmentPage`:
- State: `filters`, `filterOpen`.
- Debounce `filters.search`.
- Use `filterFulfillmentRows`.
- Preserve the `?orderId=` deep-link filter.
- Render active filter chips and count text.

Update `FulfillmentTable`:
- Add a `Tags` column or show tag chips in the line/mobile area.
- Keep the existing Employee column.

---

## 5. Order Note Log

### Service

Create `src/modules/laundry/modules/orders/services/orderNoteService.ts`:

```ts
export async function addOrderNote(orderId: string, body: string): Promise<OrderNote>;
export async function updateOrderNote(noteId: string, body: string): Promise<OrderNote>;
export async function deleteOrderNote(noteId: string): Promise<void>;
```

- Trim and reject empty bodies.
- Reject if the order is missing/deleted.
- Use `recordOrderEvent` with `NoteAdded`, `NoteUpdated`, `NoteRemoved`.
- Set `createdAt`/`updatedAt` appropriately.
- No author field.

### Hook

Create `src/modules/laundry/modules/orders/hooks/useOrderNotes.ts`:

```ts
export function useOrderNotes(orderId: string | null): OrderNote[] | undefined;
```

- Live query by `orderId`, sorted newest first.

### UI

Create `src/modules/laundry/modules/orders/components/NoteDialog.tsx`:
- Add/edit note dialog with multiline `TextField`.
- `FormDialog` with busy/error state.
- Max length validation (use 2000 characters).

Create `src/modules/laundry/modules/orders/components/OrderNotesPanel.tsx`:
- Header with `Notes (n)` and `Add note`.
- Newest-first list.
- Each entry shows body, `formatDateTime(createdAt)`, and an `Edited` marker when `updatedAt !== createdAt`.
- Edit and Delete actions; Delete uses `ConfirmDialog`.
- Empty state text when no notes.

Integrate into `OrderDetailPage`:
- Add `OrderNotesPanel` as a full-width section near `Order history`.
- Remove the old read-only `order.notes` block from the metadata card.

Cleanup:
- `OrderSettingsDialog`: remove the Notes field.
- `OrderHeaderInput`: remove `notes`.
- `updateOrderHeader`: remove notes handling.
- `OrderDetailPage`: remove `order.notes` access.
- Seed data: remove `Order.notes` and emit `OrderNote` records.

---

## 6. Tags

### Module structure

Create `src/modules/laundry/modules/tags/`:

- `types.ts`
- `services/tagService.ts`
- `hooks/useTags.ts`
- `components/TagChips.tsx`
- `components/TagManagerDialog.tsx`
- `components/OrderTagsDialog.tsx`
- `index.ts`

### Types

```ts
export const TAG_COLORS = [
  "#b91c1c",
  "#b45309",
  "#0f766e",
  "#0369a1",
  "#6d28d9",
  "#be185d",
  "#475569",
] as const;

export type TagInput = {
  name: string;
  color: string;
};
```

### Service

`tagService.ts`:

```ts
export async function createTag(input: TagInput): Promise<Tag>;
export async function updateTag(tagId: string, input: TagInput): Promise<Tag>;
export async function archiveTag(tagId: string): Promise<void>;
export async function setOrderTags(orderId: string, tagIds: string[]): Promise<void>;
export async function attachTag(orderId: string, tagId: string): Promise<void>;
export async function detachTag(orderId: string, tagId: string): Promise<void>;
```

Rules:
- `nameKey = name.trim().toLowerCase()`.
- Reject empty names and duplicate `nameKey` among non-archived tags.
- Validate `color` is one of `TAG_COLORS`.
- `archiveTag` sets `deletedAt`; existing order links remain.
- `setOrderTags` replaces the order's links in one transaction and records `TagsChanged`.
- Attaching an archived tag is rejected.
- Check the order exists and is not deleted.

### Hooks

```ts
export function useTags(): Tag[] | undefined;          // active only, name sorted
export function useAllTags(): Tag[] | undefined;       // includes archived
export function useOrderTags(orderId: string | null): Tag[] | undefined;
export function useAllOrderTags(): OrderTag[] | undefined;
```

### Components

`TagChips.tsx`:
- Renders chips with the tag color.
- Supports `max` and optional `onDelete`.
- Archived tags render muted only when displayed on historical orders.

`TagManagerDialog.tsx`:
- Create tag (name + color swatches).
- Edit name/color.
- Archive with confirm.
- Optional archived section so archived tags remain discoverable.

`OrderTagsDialog.tsx`:
- Multi-select Autocomplete of active tags.
- Quick-create link/button opening `TagManagerDialog`.
- Save calls `setOrderTags`.

### Integration

- `OrdersToolbar`: `Manage tags` button opens `TagManagerDialog`.
- `OrderDetailPage`: show `TagChips` in the metadata card and an `Edit tags` button opening `OrderTagsDialog`.
- `OrdersTable` and mobile card: show tags.
- Filter dialogs: tags multi-select from active tags.
- `src/modules/laundry/modules/tags/index.ts` exports the components/hooks/services/types.
- Add `Tag`, `OrderTag` to the root `src/modules/laundry/index.ts` type exports if other modules need them.

---

## 7. Ordered Implementation Tasks

1. Update `db/types.ts`, `db/indexes.ts`, `db/schema.ts`, `db/database.ts`, and `lib/ids.ts` for the new model and v3 migration.
2. Update `db/seedData.ts` and `db/seed.ts` for Claimed lines, item sales, tags, and notes.
3. Update line status type, labels, transitions, stock posting, `confirmOrder`, `fulfillOrder`, `cancelOrder`, and fulfillment queries.
4. Update `OrderLinesTable`, `OrderDetailPage`, `OrderChips`, and `LineStatusDialog` for Service-only fulfillment and `Claimed` UI.
5. Add `lib/dateRange.ts` and shared filter components.
6. Add order filter types, row enrichment, filtering service, filter dialog, toolbar, and page integration.
7. Add fulfillment filter types, row enrichment, filtering service, filter dialog, toolbar, and page integration.
8. Add the note service, hook, dialog, panel, and detail integration; remove legacy note-field usage.
9. Add the tags module, management dialog, order-tag dialog, chips, table/detail integration, and filter participation.
10. Grep for stale `Delivered`, `order.notes`, and `completeItemLine` references and remove/update them.
11. Run `bun run typecheck` and `bun run lint`; fix all issues.

---

## 8. Validation

### Automated

- `bun run typecheck`
- `bun run lint`

### Fresh database

- Clear the `laundry` IndexedDB database and reload.
- Verify seeded:
  - Orders, lines, tags, order tags, and order notes load.
  - Item lines in confirmed/fulfilled/refunded seeds are `Claimed`.
  - Stock movements include item `Sale` entries at confirmation time.
  - Fulfillment lists only Service lines.

### Existing v2 database migration

- With an existing v2 browser database, reload the app.
- Verify:
  - No `Delivered` line statuses remain.
  - Legacy order notes appear in the note log.
  - Confirmed order Item lines are `Claimed`, absent from Fulfillment, and have exactly one `Sale` movement.
  - No duplicate stock movements were created.

### Business scenarios

1. Draft order with one Service + one Item + one Custom line:
   - Confirm order.
   - Item and Custom become `Claimed`; Item stock decreases once.
   - Fulfillment shows only the Service line.
   - Move Service `Received -> InProgress -> Ready -> Claimed`.
   - `Fulfill order` remains disabled until the Service line is `Claimed`, then fulfills.
2. Add a bleach Item line:
   - Its stock movement posts at confirmation.
   - It never blocks or appears in Fulfillment.
3. Order with only Item/Custom lines:
   - Confirmation posts item stock and claims lines.
   - Fulfillment is empty; order can be fulfilled.
4. Cancel a confirmed order:
   - Already-claimed add-ons remain claimed and their stock is not restored.
   - Warning copy mentions posted stock.
5. Orders filters:
   - Combine status + customer + employee + date preset + tag + payment state.
   - Active chips remove one filter at a time; `Clear all` resets.
   - Custom date range is inclusive.
6. Fulfillment filters:
   - Combine customer + employee + status + date + tag + unassigned.
   - `?orderId=` deep link still narrows the list.
7. Notes:
   - Add, edit, delete on Draft, Confirmed, and Fulfilled orders.
   - Order history records add/update/remove events.
   - Legacy notes remain after migration.
8. Tags:
   - Create tag, attach multiple tags, filter by any selected tag.
   - Archive a tag; it disappears from pickers/filters but remains visible on old orders.
   - Duplicate tag names (case-insensitive) are rejected.

---

## 9. Risks and Guardrails

- The v3 upgrade writes stock movements. Keep it idempotent and transactional; never throw on shortage, use `allowNegativeOverride` for migration-posted sales.
- Removing `Order.notes` is a breaking type change; grep for all references before typecheck.
- Item auto-claim at confirmation changes seeded stock totals and dashboard low-stock output; this is expected.
- Do not add a date-picker package; use native date inputs.
- Keep order status `Fulfilled` everywhere; only line status becomes `Claimed`.
- Order totals, discounts, payments, and refunds must remain unchanged by the line-status/fulfillment refactor.
