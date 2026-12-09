# Laundry Module — Multi-Task Implementation Plan

Source: `src/modules/laundry/docs/task/1-task-update.md`

## Goal

Deliver all ten requests in the Laundry module: table selection/centering/actions, customer addresses, persistent sidebar, inventory order links, searchable customer picker, dashboard charts, per-order service recipe overrides, order history, and a fulfillment board with employee management.

## Confirmed Decisions

- **Customer addresses**: add a real `customerAddresses` store. A customer can have many addresses; exactly one is primary. The customer dialog uses radio selection so only one address is selectable as primary.
- **First column is clickable, not a checkbox**: clicking the primary column opens the row detail/edit view (Orders → order detail; entities with dialogs → their edit dialog).
- **Employees**: add an Employee module (CRUD). Assign multiple employees to an **order** via `orderEmployees`. The Fulfillment page filters orders/tasks by assigned employee.
- **Action "View"**: add an explicit View icon action where a detail destination exists (Orders → detail, Movements/Payments → order detail). For list-only entities, the clickable first column + edit dialog is the view path.
- **Service recipe overrides** are stored per order line as a snapshot; editing is allowed while the order is Draft, or while Confirmed and the line is still `Received` with no consumption posted.
- **Order history** is an append-only `orderEvents` log, shown in a History dialog from the Orders table and as a timeline on the order detail page.
- Charts use `@mui/x-charts` (already installed).

## Phase 0 — Shared Foundations

1. **Shared grid helpers** (`src/modules/laundry/shared/components/`)
   - `GridCell.tsx`: flex wrapper (`display:flex; alignItems:center; width:100%; height:100%; minWidth:0`) with optional `justify` prop.
   - `gridActions.tsx`: helper to build icon-based `GridActionsCellItem` (accepts MUI icon, color, label, onClick, `showInMenu`).
   - `ClickableCell.tsx`: text/link button styled as a cell link for first-column navigation.
2. **Theme fix** (`src/modules/laundry/theme.ts`)
   - Add `MuiDataGrid.styleOverrides.cell` with `display:"flex", alignItems:"center"`.
   - Ensure custom-rendered cells use `GridCell` so chips/actions/text are vertically centered; center non-text columns (status, actions, chips) horizontally via `align:"center", headerAlign:"center"`.
   - Keep numeric columns right-aligned, text left-aligned.
3. **DB foundations**
   - `db/indexes.ts`: add `customerAddresses`, `employees`, `orderEmployees`, `orderEvents`, `orderLineConsumables`.
   - `db/schema.ts`: bump `SCHEMA_VERSION` to `2`; indexes:
     - `customerAddresses: "id, customerId"`
     - `employees: "id, isActive, name"`
     - `orderEmployees: "id, orderId, employeeId, &[orderId+employeeId]"`
     - `orderEvents: "id, orderId, createdAt, [orderId+createdAt]"`
     - `orderLineConsumables: "id, orderLineId, itemId, [orderLineId+itemId]"`
   - `db/database.ts`: add EntityTable fields.
   - `db/types.ts`: add `CustomerAddress`, `Employee`, `OrderEmployee`, `OrderEvent`, `OrderLineConsumable`; add optional `consumablesSnapshotAt?: string | null` to `OrderLine`; add event type union.
   - `lib/ids.ts`: add prefixes `address: "adr"`, `employee: "emp"`, `orderEmployee: "oem"`, `orderEvent: "oev"`, `lineConsumable: "olc"`.
   - `db/seedData.ts` / `db/seed.ts`: add seed addresses and employees (and a couple of `orderEmployees` assignments for demo data). Existing databases are not reseeded; UI must work without seed rows.
4. **Exports/nav/routes**
   - `shared/navigation.ts`: add "Employees" and "Fulfillment" under Operations.
   - `modules/laundry/index.ts`: export new pages.
   - Add route wrappers: `src/app/modules/laundry/employees/page.tsx`, `src/app/modules/laundry/fulfillment/page.tsx`.

## Phase 1 — Quick Fixes

5. **Sidebar persistence** (`shared/components/LaundryAppShell.tsx`)
   - Remove the document-click effect that auto-collapses the desktop sidebar.
   - Keep the Zustand persisted `sidebarCollapsed` state and rehydration.
   - Keep the mobile temporary drawer closing only on navigation.

6. **Inventory movement order link** (`modules/inventory/components/MovementsTable.tsx`)
   - Render the Order cell as a Next `Link` to `/modules/laundry/orders/{orderId}` when `row.orderId` exists; plain text otherwise. Use `Route` typing.

7. **Searchable customer picker** (`modules/orders/components/NewOrderDialog.tsx`)
   - Replace the `Select` with MUI `Autocomplete` using `useCustomerOptions` (`filterOptions` case-insensitive on label; `noOptionsText`).
   - Keep validation (`createDraft` rejects empty/invalid customer).
   - Show the customer's primary address as read-only helper text after selection (load via a new `usePrimaryCustomerAddress` hook) if available.

## Phase 2 — Table UX

8. **First column clickable** (apply to all DataGrids)
   - Orders: `orderNumber` → Link to order detail.
   - Customers: `name` → open Edit customer dialog.
   - Catalog Services: first column (SKU) and name → open Edit service dialog.
   - Catalog Items: first column (SKU) and name → open Edit item dialog.
   - Inventory Stock: item name → open Adjust stock dialog.
   - Discounts: `code` → open Edit discount dialog.
   - Payments: `orderNumber` → Link to order detail (first column is a date; keep order number as the clickable key).
   - Order detail lines: description → Edit line (Draft) or open the status dialog (Confirmed).
   - Use `ClickableCell` and cursor/hover styling.

9. **Actions become icon buttons** (all tables)
   - Replace Typography text icons with MUI icons (`VisibilityOutlined`, `OpenInNew`, `EditOutlined`, `DeleteOutline`, `ArchiveOutlined`, `AddCircleOutline`, `Tune`, `PlayArrow`, `CheckCircleOutline`, `CancelOutlined`, `History`).
   - Use tooltips/labels; reduce action column widths; move secondary actions into `showInMenu` when more than three.
   - Tables: Orders, Customers, Services, Items, Stock, Discounts, OrderLines, Fulfillment, Employees.
   - Add a "View" action for Orders (and Payment/Movement order links) per the confirmed decision.

10. **Add View action where a detail exists**
    - Orders: View → navigate to order detail.
    - Movements/Payments: order link is the view path.
    - Other entities: Edit dialog is the view path via the clickable first column.

## Phase 3 — Customer Addresses

11. **Customer address model/service**
    - Add `modules/customers/types.ts`: `AddressInput`, `CustomerAddress` in input, extend `CustomerInput`.
    - Add `modules/customers/services/customerService.ts`: normalize addresses (trim, drop empty, exactly one `isPrimary`), persist/update/delete in a transaction with `customerAddresses`.
    - Add hooks in `useCustomers.ts`: `useAllCustomerAddresses`, `useCustomerAddresses(customerId)`, `usePrimaryCustomerAddress(customerId)`, and grouping helper in `customerStats.ts`.

12. **Customer UI**
    - `CustomerDialog.tsx`: add an "Addresses" section (label, street/line1, line2, city, region, postal code, notes) with add/remove and a `RadioGroup` selecting exactly one primary address. Keep contact numbers unchanged.
    - `CustomersTable.tsx`: show primary address (label + city) and an address count; keep main contact column.
    - `CustomersPage.tsx`: load addresses, group by customer, pass to table and dialog.
    - `CustomerInput` callers must send `addresses`.

## Phase 4 — Employees

13. **Employee module** (`src/modules/laundry/modules/employees/`)
    - Types: `EmployeeInput`, employee filters.
    - Service: `saveEmployee`, `archiveEmployee` (soft delete), `assignEmployeesToOrder(orderId, employeeIds)`, with validation and order-event logging.
    - Hooks: `useEmployees`, `useActiveEmployees`, `useOrderEmployees`, `useAllOrderEmployees`, `useEmployeeOptions`.
    - Components: `EmployeesPage`, `EmployeesToolbar`, `EmployeesTable` (clickable first column, icon actions), `EmployeeDialog`, `DeleteEmployeeDialog`.
    - Fields: name, role, phone (optional), active switch.
    - Route and nav entry under Operations.

## Phase 5 — Fulfillment Board

14. **Fulfillment data**
    - `modules/fulfillment/types.ts`: `FulfillmentRow` (`order`, `line`, `customerName`, `employees`), filters (employeeId, status, search).
    - Hook `useFulfillmentRows()`: join confirmed orders, non-deleted lines not `Delivered`/`Cancelled`, customers, and order employees.
    - `modules/fulfillment/components/`: `FulfillmentPage`, `FulfillmentToolbar` (employee filter, status filter, search), `FulfillmentTable`, `AssignEmployeesDialog`, `LineStatusDialog`.
    - Table columns: Order (clickable), Customer, Line/Description, Type, Status, Assigned employees (chips), Updated, Actions.
    - Actions: set status (dialog limited to valid transitions), quick advance, cancel, view order, assign team.
    - Fulfillment filter by employee uses order-level assignments.
    - Track status changes through `updatedAt` + order events.

15. **Order team integration**
    - `OrderDetailPage.tsx`: show assigned employees as chips in the header/info card and a "Manage team" button.
    - Add "Open fulfillment" link filtered by order (`?orderId=`).
    - `FulfillmentPage` honors `orderId` search param.
    - Log "Team updated" order events on assignment changes.

## Phase 6 — Order History

16. **Event service/UI**
    - `modules/orders/services/orderEventService.ts`: `recordOrderEvent(orderId, type, message)` using `orderEvents`. Call after successful mutations (create/update/place/confirm/fulfill/cancel, line add/update/remove/status, payment/refund, discount apply/remove, employee assignment).
    - Hooks: `useOrderEvents(orderId)`, `useLatestOrderEvents()` for table last-activity.
    - `OrderHistoryDialog.tsx`: timeline list (timestamp, icon/type, message).
    - `OrdersTable.tsx`: add a History icon action; optionally add a "Last activity" column.
    - `OrderDetailPage.tsx`: add an Order timeline SectionCard.
    - Keep logging outside primary transactions; the helper should not roll back the business operation if event writing fails.

## Phase 7 — Per-Order Service Recipe Override

17. **Snapshot on line creation**
    - `lineService.addLine`: for Service lines, copy the selected service's `serviceConsumables` into `orderLineConsumables` and set `consumablesSnapshotAt`.
    - Accept optional `consumables` in `LineInput` for UI-provided overrides; default to the service recipe.

18. **Stock/reservation use per-line snapshot**
    - `stockService.computeReservedMap`: use `orderLineConsumables` for lines with `consumablesSnapshotAt`; fall back to live service recipe for legacy lines. Update `ReservedSource` and all callers (`useInventory`, `useDashboard`, `loadReservedMap`, `completeServiceLine`).
    - `completeServiceLine`: consume the line snapshot when present, otherwise fall back to the live recipe.
    - `removeLine`: cascade delete `orderLineConsumables`.

19. **Line dialog override editor**
    - Add `updateLineConsumables(lineId, rows)` in `lineService.ts` with the Draft / Confirmed-before-consumption rule.
    - `LineDialog.tsx`: for Service lines show an editable "Consumed items" editor (item select + quantity + add/remove). On add, prefill from the selected service recipe; changing service resets defaults. On edit, load existing line consumables via a new hook.
    - Keep the catalog ServiceDialog as the default recipe management screen.

## Phase 8 — Dashboard Trend Chart

20. **Trend data**
    - `dashboardStats.ts`: add `TrendPeriod = "today" | "week" | "month"`, bucket helpers, and `computeTrend(orders, payments, refunds, period)` returning labels + orders + payments series. Today = hourly buckets; week = 7 daily buckets; month = 30 daily buckets.
    - `useDashboard.ts` or a new `useDashboardTrend(period)` live query.
21. **Chart UI**
    - Add a `SectionCard` "Orders & payments" with a `ToggleButtonGroup` (Today/Week/Month) and `BarChart` (two series) from `@mui/x-charts`.
    - Currency axis/tooltip formatting; responsive height; empty state when no data.

## Phase 9 — Validation

- `bun run lint`
- `bun run typecheck`
- Manual smoke (dev server):
  - Sidebar stays open/closed after reload; no auto-collapse on outside click.
  - Custom-rendered cells are vertically centered; action columns show icons; first columns open details.
  - Customer add/edit persists multiple addresses with exactly one primary.
  - New order customer Autocomplete filters by typing.
  - Inventory movement Order opens the order.
  - Service line recipe override changes reservation/consumption; removing all recipe rows consumes nothing.
  - Order history records lifecycle and line status changes.
  - Employee CRUD; assign multiple employees to an order; fulfillment filters by employee; status action updates the line and writes history.
  - Dashboard chart switches Today/Week/Month.

## Risks / Notes

- **Dexie migration**: adding stores requires the version bump. Existing users keep data; new stores start empty. Do not change existing store indexes destructively.
- **Legacy service lines** have no snapshot; they intentionally fall back to the live service recipe. New lines always snapshot.
- **Order event logging** is best-effort and must not break the primary mutation.
- **DataGrid v9 APIs**: check `node_modules/@mui/x-data-grid` docs for current props before editing (`checkboxSelection` is not used per the decision).
- Avoid repeating grid cell/action logic; use the shared helpers from Phase 0.

## Out of Scope

- Real backend/database; remains IndexedDB/Dexie mock data.
- Address selection per order (addresses are customer-level with one primary).
- Authentication/authorization for employees.
- Bulk selection toolbar (not selected; first column is click-to-open).
