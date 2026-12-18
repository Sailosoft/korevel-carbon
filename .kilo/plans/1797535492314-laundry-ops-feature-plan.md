# Laundry Ops — Full Feature & Integrity Plan

## Goal & constraints

Implement all 27 requested laundry features/fixes inside `src/modules/laundry`, keeping the app offline-first (Dexie/IndexedDB) and mockup-only.

- **Schema**: bump `SCHEMA_VERSION` to `4`; one `migrateV3ToV4` upgrade plus `ensureBaseline()` so existing DBs gain settings/roles/superadmin/backfills without losing data.
- **Currency/tax**: stay PHP (`CURRENCY`); tax stays exclusive (rate applied to discounted line net).
- **Auth**: simulated, no login page/passwords. Persisted `currentUserId` selects the actor; seeded `superadmin` (SystemAdmin) is the default. Header has “Login As”.
- **RBAC**: `hasPermission(role, permission)` returns true when `role.isSuperAdmin`; otherwise checks `role.permissions`. Enforce in UI and services.
- **Audit**: `OrderEvent` stores `actorId/actorName` (+ optional `orderLineId`); global `activityLog` stores admin/ops/finance actions. Audit writes are best-effort.
- **Soft delete**: user-visible records get `deletedAt`, restored from Trash; payments use `Voided` status, never delete.
- **Pure math** in `lib/` or `services/*Stats.ts`: totals, financials, report builders, drawer math.
- **Deps/routing**: `bun add qrcode jsbarcode`; no other deps. Move existing pages into `(app)` route group (URLs unchanged); add `(print)` and `(public)` groups with minimal layouts.

---

## Schema v4

Update `db/types.ts`, `db/indexes.ts`, `db/schema.ts`, `db/database.ts`, `db/seedData.ts`, `db/seed.ts`.

### Changed records

- `Customer`: `email: string | null`, `notes: string | null`, `loyaltyPoints: number`, `creditBalance: number`.
- `Service`: `categoryId`, `cost` (minor, labor/overhead per unit).
- `Item`: `categoryId`, `cost` (minor unit cost), `defaultSupplierId`.
- `Order`: `dueAt`, `estimatedMinutesTotal`, unique random `trackingToken`, `sourceOrderId`, `loyaltyAwardedAt`, `suppressedAutoDiscountIds: string[]`.
- `OrderLine`: `unitCostSnapshot`, `estimatedMinutesSnapshot`, `startedAt`, `readyAt`, `claimedAt`, `dueAt`.
- `Discount`: `isAutomatic`, `stackable`, `priority`.
- `AppliedDiscount`: `source: "Manual"|"Code"|"Automatic"`, `overrideReason`.
- `Payment`: `isDeposit`, `tenderedAmount`, `changeAmount`, `voidedAt`, `voidReason`, `redeemedPoints`, `creditAllocations: {customerPackageId; amountMinor}[] | null`. Extend `PaymentMethod` with `"StoreCredit" | "Loyalty"` and `PaymentStatus` with `"Voided"`.
- `Refund`: requester/approver/rejecter actor ids+names, timestamps, `rejectionReason`.
- `StockMovement`: `reason`, `correctionOfMovementId`, `unitCost`. Extend type with `ServiceConsumptionReversal`, `SaleReversal`, `Wastage`, `CycleCount`, `PurchaseReceipt`.
- `OrderEvent`: `actorId`, `actorName`, optional `orderLineId`, `metadata`. Extend types with duplicate/reopen, line-employee, payment capture/void, refund lifecycle, garments, machines, stock restore, loyalty redeem.
- `OrderFinancials`: keep existing fields; add `authorizedTotal`, `pendingTotal`. `paidTotal` counts captured statuses only (`Paid`, `PartiallyRefunded`, `Refunded` with `paidAt`); refunds count `Completed` only.

### New stores (id primary key; indexes per `SCHEMA`)

- `settings`: singleton `"default"` — store name, address lines/city/postal, phone/email, `taxLabel`, `taxId`, `defaultTaxRate`, `orderNumber {prefix, includeDate, dateFormat, padding, reset}`, `receiptFooter`, `slipFooter`, `invoiceFooter`, `loyalty {enabled, earnMinorPerPoint, pointValueMinor, minRedeemPoints}`.
- `roles`: name/nameKey, description, `permissions: string[]`, `isSuperAdmin`, `isSystem`, `deletedAt`.
- `users`: username/usernameKey, displayName, roleId, optional employeeId, isActive, `deletedAt`.
- `activityLog`: module, entityType, entityId, action, summary, metadata, actorId/Name, createdAt.
- `categories`: name/nameKey, `kind: "Service"|"Item"|"Both"`, description, sortOrder, isActive, deletedAt.
- `orderLineEmployees`: orderLineId, employeeId, createdAt; unique pair.
- `machines`: name, code/codeKey, `type: "Washer"|"Dryer"|"Press"|"Other"`, capacityLabel, `status: "Available"|"Maintenance"|"Retired"`, last/nextMaintenanceAt, notes, deletedAt. `machineMaintenanceLogs`: machineId, type, notes, costMinor, performedAt, actor snapshot, nextDueAt.
- `orderMachines`: orderId, machineId, assignedAt, `releasedAt: string | null`.
- `garments`: orderId, orderLineId, unique `tagCode`, description, color, brand, size, material, condition/defect/stain/care notes, status (same as line), deletedAt.
- `garmentIssues`: garmentId, orderId, orderLineId, `type: "Defect"|"Stain"|"Damage"|"Missing"|"Other"`, note, `status: "Open"|"Resolved"`, `visibleToCustomer`, reporter/anchor, resolvedAt.
- `loyaltyTransactions`: customerId, `type: "Earn"|"Redeem"|"Adjust"|"Reverse"`, signed points, orderId/paymentId, note, actor snapshot, createdAt.
- `prepaidPackages`: name/nameKey, description, priceMinor, creditMinor, bonusMinor, validityDays, isActive, deletedAt. `customerPackages`: customerId, packageId, name, original/remainingCreditMinor, purchasedAt/expiresAt, `status: "Active"|"Exhausted"|"Expired"|"Voided"`, paidAmountMinor/paidMethod, `source: "Purchase"|"Subscription"|"Adjustment"`.
- `subscriptionPlans`: name/nameKey, description, priceMinor, creditMinor, `interval: "Weekly"|"Monthly"|"Quarterly"`, isActive, deletedAt. `customerSubscriptions`: customerId, planId, `status: "Active"|"Paused"|"Cancelled"`, startedAt, nextBillingAt, lastBilledAt, deletedAt. `subscriptionBillings`: subscriptionId/customerId, period start/end, amountMinor/creditMinor, `status: "Billed"|"Paid"|"Voided"`, paidMethod/paidAt.
- `suppliers`: name/nameKey, contact/phone/email/address/notes, isActive, deletedAt.
- `purchaseOrders`: unique poNumber, supplierId, `status: "Draft"|"Ordered"|"PartiallyReceived"|"Received"|"Cancelled"`, dates, notes, totals, deletedAt. `purchaseOrderLines`: poId, itemId, quantity, receivedQuantity, unitCost, lineTotal.
- `stockCounts`: unique countNumber, `status: "Draft"|"Counting"|"Posted"|"Cancelled"`, scope/categoryId, notes, timestamps/actor. `stockCountLines`: stockCountId, itemId, systemQuantity snapshot, countedQuantity, variance, note.
- `expenses`: expenseAt, category, description, amountMinor, `method: "Cash"|"Card"|"BankTransfer"|"EWallet"`, reference, vendor, notes, creator snapshot, deletedAt.
- `cashDrawerSessions`: `status: "Open"|"Closed"`, openedAt/by, openingFloatMinor, closedAt/by, countedCashMinor, expectedCashMinor, varianceMinor, notes, `summary: CashDrawerSnapshot | null`. Snapshot holds payment/refund breakdown by method, cash refunds/expenses/package/subscription/manual cash, expected/counted/variance, order sales/tax summary. `cashMovements`: sessionId, `type: "CashIn"|"CashOut"`, amountMinor, reason, actor, createdAt.
- `discountOverrides`: orderId, discountId, `action`, reason, actor, createdAt.

### Migration/seed

- `migrateV3ToV4`: create default settings, SystemAdmin role (`isSuperAdmin`, system), `superadmin` user, demo roles/users as needed; backfill every new field with null/0/false/empty defaults, unique order `trackingToken`s, legacy event actors `"System (pre-upgrade)"`, default discount flags (`isAutomatic:false`, `stackable:true`, `priority:100`).
- `ensureBaseline()` runs on every boot (including non-empty DB); `runSeed` only inserts demo data when empty. Expand seed with categories, users/roles, costs, machines, suppliers/PO, packages/subscriptions, expenses, drawer history, garments/issues.

---

## Implementation order

### Phase 0 — Foundations

**Task 1. Schema v4 + baseline boot**
- Apply the schema above; add upgrade + baseline; ensure all reads exclude `deletedAt !== null`. Accept: fresh seed and v3 upgrade both boot; no duplicate order numbers/tokens; old data intact.

**Task 2. Settings module + wiring (Req 10b, 11, 12)**
- New `modules/settings`: types/defaults, `getSettings`/`saveSettings` (validation, `settings.manage`, activity), `useSettings` live hook, `SettingsPage` at `/modules/laundry/settings` with Store, Tax, Numbering, Receipt/Slip/Invoice footers, Loyalty tabs.
- Rewrite `orderNumber.ts`: `${prefix}${includeDate ? "-"+date : ""}-${paddedSeq}`; reset window Daily/Monthly/Yearly/Never; derive highest from existing orders in current window with matching prefix; collision-check unique orderNumber; never renumber existing orders. Use settings default tax for new lines when `taxRate` omitted; existing lines keep tax.
- Receipts/slips/Z-report read store name/address/tax/footers. Accept: prefix change affects only new orders; numbering resets and remains unique; settings guarded and audited.

**Task 3. Auth, roles, users, Login As, RBAC (Req 1–3)**
- `modules/auth`: permission constants covering every module/action (e.g. `orders.view/manage/cancel/reopen`, `payments.view/collect/void/refund.request/refund.approve`, `inventory.view/manage/count/purchase`, `finance.view/expenses/drawer`, `users.view/manage`, `settings.view/manage`, `audit.view`, `trash.view/manage`, etc.).
- `authService`: seed/ensure roles (`SystemAdmin` super/system, `Manager`, `Cashier`, `Technician`) and users (`superadmin` linked to none; one demo user per role); `hasPermission` with `isSuperAdmin` bypass; `assertPermission`; `getActorSnapshot`; `listAssignableUsers`.
- Persistent `authStore` (`currentUserId`). Bootstrap order: seed/baseline → rehydrate → resolve active user, fallback superadmin. Add `usePermission` + `RequirePermission`; sidebar filters by permissions; direct URL shows Access Denied.
- `usersService`: user/role CRUD, unique username/role name, soft delete; cannot deactivate/delete last active SystemAdmin; SystemAdmin role `isSuperAdmin` immutable; soft-deleted users can be restored via Trash.
- UI: `UsersPage` `/modules/laundry/users` (Users / Roles tabs; role permission checkbox matrix; user role/employee link/active). `LaundryTopBar` always visible (desktop sticky top bar; mobile merged into AppBar) shows current user + role, “Login As” menu of active users, manage link when allowed. Switching user notifies, logs activity, updates gates.
- Accept: superadmin can access all routes regardless of permissions; other users gated in UI and services; no login page.

**Task 4. Order event actor + activity log (Req 4, 26 foundation)**
- `recordOrderEvent` fills actor snapshot, accepts `orderLineId`/metadata; line actions pass line id. New `recordActivity` service/store; instrument all mutations across tasks (auth, settings, customers, catalog, stock, payments, discounts, orders, machines, garments, loyalty, finance, trash).
- Update Order history/detail to show actor; add outlet history filtered by line. New `/modules/laundry/activity` page (`audit.view`): tabs All activity / Task queue history / Order events; filters actor, module, action, date range, search; CSV optional. Legacy shows `System (pre-upgrade)`.
- Accept: every new action records who did it; task history shows per-line transitions.

### Phase 1 — Money, stock, order integrity

**Task 5. Payments & refunds completeness (Req 6)**
- Update `computeFinancials` and all consumers for captured-only paid totals, separate authorized/pending, completed-only refunds; exclude voided/failed everywhere.
- `recordPayment`: modes collect now (`Paid`) / authorize (`Authorized`) / pending (`Pending`) / deposit; partial amounts allowed; cash `tenderedAmount` ≥ amount stores `changeAmount`; cash cannot be Authorized; validate amount ≤ outstanding and authorized+pending ≤ remaining uncovered balance. `paidAt` only for Paid. Loyalty/StoreCredit options resolve from customer balances (Task 12; initially hidden until implemented).
- `capturePayment(id)` Authorized/Pending → Paid (revalidate outstanding). `voidPayment(id, reason)` Paid/Authorized/Pending with no Completed refunds → `Voided` + timestamp/reason; restores loyalty points/store-credit allocations; never delete. UI includes “Void & recollect” (void then open prefilled payment dialog). Recompute order/outstanding.
- Refund workflow: `requestRefund` → `Requested` (does not change financials); `approveRefund` → `Approved`; `completeRefund` → `Completed` (sets `refundedAt`, updates payment status using Completed refunds only, marks order `Refunded` when fully refunded); `rejectRefund(id, reason)` → `Rejected`. Validate refund ≤ payment's unrefunded balance including open requests. Permissions: request `payments.refund.request`; approve/complete/reject `payments.refund.approve` (SystemAdmin bypass; log everything).
- UI: `PaymentDialog` amount/method/mode/deposit/reference + live cash change preview; payments panel and ledger show status, deposit/authorized/pending, actions Capture, Void, Void & recollect, Request/Approve/Reject/Complete refund, pending approvals; after payment offer Print receipt.
- Accept: deposit/authorization/pending flows work; cash change stored; voided payments excluded; refund only affects totals at Completed; permissions separate request vs approval.

**Task 6. Cancel/void stock restoration + corrections (Req 7)**
- Add transactional reversal helpers in `stockService`: find un-reversed `Sale`/`ServiceConsumption` movements for line/order, create opposite `SaleReversal`/`ServiceConsumptionReversal` with `correctionOfMovementId`, reason, order/line link; update item stock; idempotent skip if reversal exists. Adjust consumption/sale idempotency checks to ignore reversed movements so reopened/reconfirmed orders can post again.
- `cancelOrder`: in one transaction reverse all order stock, set non-cancelled lines Cancelled, release discount usedCount once for all applied discounts, remove applied applications, record OrderCancelled + StockRestored (include restored count/items); return restored info. `transitionLine` → Cancelled: reverse that line’s posted stock, remove line-level discounts, recalc; excluded cancelled lines from totals/discount base.
- Corrections: `restoreStockForCancelledOrder(orderId, reason)` for legacy cancelled orders/missing reversals; stock adjustment dialog reasons (Correction, Wastage, Damaged, Expired, Other); movement table shows correction link/reason and new types. Order detail shows “Restore stock” for cancelled orders when un-reversed movements remain (`inventory.manage`); cancel dialogs preview restored movements; remove manual-adjust copy.
- Accept: cancel/line-cancel restores stock exactly once; old movements retained; repeat restore idempotent; discount usage released; no double consumption after reopen.

**Task 7. Order convenience + discount engine (Req 22)**
- `duplicateOrder(orderId, mode)`: Reorder → new Draft with current active prices, current tax default, current recipes/costs; Duplicate → copies original price/tax/consumable/cost snapshots. Copy customer, tags, notes (duplicate), custom lines; never copy payments, refunds, discounts, employees, garments, machines, due dates, loyalty; new number/token; `sourceOrderId`; event. Orders list/detail actions.
- `reopenOrder(orderId)`: only Cancelled orders with no Paid/Authorized/Pending payments and no non-rejected refunds; set Draft, clear cancelledAt, lines → Received with cleared consumption/timer fields, garments → Received, recalc; event. UI errors clearly.
- Discount upgrades: extend Discount form/list with `isAutomatic`, `stackable`, `priority`. `ApplyDiscountDialog` gets code entry (`findDiscountByCode` normalized) plus existing picker, Auto/Non-stackable indicators. `applyDiscount` accepts `source` and `overrideReason`: if new discount non-stackable conflicts with existing applications, or existing non-stackable blocks it, require reason and replace existing applications; log `discountOverrides` + event with reason. `removeDiscount(id, reason?)`: required reason for automatic applications; add to order `suppressedAutoDiscountIds`. `syncAutomaticDiscounts(orderId)`: recompute auto applications by priority (ignore suppressed/invalid), allow non-stackable only when no other applications, apply stackable; recalc once; log changes; call after draft line/consumable changes and expose “Apply automatic promotions”.
- Accept: reorder/duplicate/reopen work with stock and timers consistent; code entry applies; non-stackable conflicts require reason; automatic promos apply/revert idempotently and stay suppressed after override removal.

### Phase 2 — Operations depth

**Task 8. Line-level employee assignment (Req 13)**
- Add `orderLineEmployees` store + `fulfillment/services/lineAssignmentService.ts`: assign/replace/add/remove line employees, `copyOrderTeamToLines`; validate active employees; event `LineEmployeesAssigned` (with orderLineId) + activity. Update employee archive to remove both order and line assignments.
- Keep order-level team (`orderEmployees`/`AssignEmployeesDialog`) on Order detail. Fulfillment rows use `lineEmployees`; employee filter and `unassignedOnly` operate on line assignees; table/board column “Assigned to” shows line team; row action opens `AssignLineEmployeesDialog`. Add line assignee chips/edit action in OrderLinesTable. Reports use line assignments.
- Accept: employee assignment is per line and visible in fulfillment/order/reports; order team remains separate; archiving cleans up.

**Task 9. Queue/Kanban, timers, ETA (Req 14)**
- On confirm: snapshot each service line `estimatedMinutesSnapshot = (service.estimatedMinutes ?? 0) * line.count`; accumulate by line createdAt from `confirmedAt` to set line `dueAt`; order `dueAt = confirmedAt + total` and `estimatedMinutesTotal` (null if no estimates). Reset timer fields on place/reopen. Add `setOrderDueDate(orderId, iso|null, reason?)` for Draft/Confirmed (manual override sets order + active line dueAt; clearing recomputes); due date field in OrderSettingsDialog/detail.
- On transitions set `startedAt` (InProgress), `readyAt` (Ready), `claimedAt` (Claimed); propagate garment statuses (Task 10). Add `lib/eta.ts` pure helpers (`formatDuration`, `timeRemaining`, `isOverdue`).
- Fulfillment: persisted `viewMode: "table"|"board"`; board columns Received/InProgress/Ready with cards showing order/customer/line/assignees/garments progress, elapsed timer (`useNow(30_000)`), ETA/overdue highlight, quick advance action (Ready → Claim). No drag-and-drop dependency. Add `overdueOnly` filter/column/badge in table; task history action per line.
- Accept: estimates produce due times; board moves update timers; overdue lines highlight/filter; manual override persists; legacy lines without ETA do not false-flag.

**Task 10. Garments, barcode/QR, self-tracking (Req 15, 16)**
- Add `bun add qrcode jsbarcode`. Build `modules/garments`: `QrCode`/`Barcode` components, `GarmentManagerDialog` (per line/piece: tag code, status, color/size/description/material, condition/defect/stain/care notes, issues add/resolve, QR preview, count vs line count), issue dialog.
- `garmentService`: `ensureGarmentsForOrder(orderId)` on confirm creates missing pieces up to `line.count` for service lines with deterministic unique `tagCode`; legacy orders get “Generate tags”. CRUD garment fields/status/issues (`visibleToCustomer`), delete issue? use status resolved; sync garment status on line transitions/cancel; events/activities with actor.
- Scanning/lookup: `lookupScanCode` resolves tagCode, orderNumber, trackingToken; global search/scan input supports hardware scanner; optional `BarcodeDetector` camera path if available. Order detail has Garments section/action + Print tags.
- Public tracking: route `/modules/laundry/track/[code]` in `(public)` group (no shell/auth); resolve `Order.trackingToken`; show store name, order number, masked customer name, statuses/ETA/progress, customer-visible garment issues only; no addresses/payments/internal notes. QR encodes tracking URL with optional `?tag=`; invalid displays not-found.
- Accept: confirm generates tags; defects/stains/issues persist with actor; QR resolves public status page; line transitions cascade; scanning/search finds order.

**Task 11. Customer profile depth + detail page (Req 17)**
- Customer service/form add optional email (validated) and notes; search includes email/notes; editing must not overwrite loyalty points/credit. Table shows email and LTV/outstanding compactly.
- `customerStats`: lifetimeValue = sum non-deleted non-Draft/Cancelled order totals minus completed refunds; outstanding = sum `computeFinancials.outstanding` for active Pending/Confirmed/Fulfilled orders; order count/last order; points/credit from customer.
- Route `/modules/laundry/customers/[id]` (`CustomerDetailPage`): profile/edit/delete, contacts/addresses, KPI cards (LTV, outstanding, orders, points, credit), loyalty/package/subscription panels, order history linking to orders, garment issues summary, quick actions.
- Accept: email/notes persist; stats reconcile with orders/payments; detail updates live.

**Task 12. Loyalty, prepaid packages, subscriptions (Req 18)**
- New `modules/loyalty` service + route `/modules/laundry/loyalty` (`loyalty.view/manage`) tabs Loyalty / Prepaid packages / Subscriptions; customer detail surfaces balances/actions.
- Loyalty: `awardOrderPoints` on order fulfillment (idempotent via `loyaltyAwardedAt`) using settings (`floor((subtotal - discountTotal) / earnMinorPerPoint)` ex-tax/shipping); ledger + customer points. Adjust with reason; reverse on full refund after fulfilment. Payment method `Loyalty` redeems points at `pointValueMinor` (min points, balance check), stores `redeemedPoints`; void/refund restores points via ledger. Points never redeem below zero.
- Prepaid packages: template CRUD (price, credit, bonus, validity days). Issue to customer with optional paid method/amount/reference (promo zero allowed) → `customerPackages` remaining = credit+bonus, expiry, update `Customer.creditBalance`, activity; cash issuance is included in drawer math. Payment method `StoreCredit` consumes active non-expired packages FIFO, stores `creditAllocations` on payment, updates balances; void/refund restores allocations. `expireCustomerPackages(now)` marks Expired and reduces balance (run on bootstrap/customer/loyalty load).
- Subscriptions: plan CRUD; subscribe/pause/resume/cancel (`nextBillingAt`); due list + manual “Bill period” creates `subscriptionBillings` Paid and issues credit package from plan, advances nextBillingAt; void billing reverses unused credit; cash billing included in drawer math. No auto-charge/scheduler.
- Accept: earn once, redeem/void/refund balanced; package credit usable/restorable/expirable; subscription bill issues credit and advances; all audited.

**Task 13. Catalog categories + cost tracking (Req 10, 19)**
- Add categories service/hooks and Catalog “Categories” tab; category filter on Services/Items; CRUD, kind Service/Item/Both, sort order, active, soft delete; category select in Service/Item dialogs; tables show category. Archived category leaves records uncategorized.
- Add cost inputs (`cost` minor ≥ 0) to Item/Service forms/tables; `defaultSupplierId` to Item (supplier picker once suppliers exist or optional).
- On `addLine` snapshot `unitCostSnapshot`: item = item.cost; service = service.cost + sum(snapshot recipe qty × item.cost); custom = 0. Existing orders backfill 0. Snapshot never changes when catalog costs change. Reorder uses current costs; Duplicate preserves snapshot.
- Accept: categories group/filter; costs persist and snapshot; new lines unaffected by later cost edits.

**Task 14. Machines / equipment (Req 20)**
- New `modules/machines` route `/modules/laundry/machines` (`machines.view/manage`): CRUD/archive, type, code, capacity, status Available/Maintenance/Retired, last/next maintenance; derived “In use” from active `orderMachines`; maintenance logs (type, notes, cost, performedAt, nextDueAt, actor) update dates; due/overdue badges and filters.
- Order detail Equipment dialog assign/release machines; block Retired/Maintenance and machines actively assigned to another order; allow multiple. On fulfill/cancel set `releasedAt` for active assignments. Event/activity. Order list optional machine display.
- Accept: no double-booking; maintenance/retired blocked; fulfill/cancel releases; machine page shows current order and due maintenance.

**Task 15. Purchasing, cycle count, wastage, reorder (Req 21)**
- Extend Inventory tabs: Stock, Movements, Recipes, Purchasing, Cycle Counts, Suppliers (`InventoryTab`). Permissions `inventory.purchase`, `inventory.count`, `inventory.manage`.
- Suppliers CRUD/archive. Purchase orders: Draft create/edit (supplier, expected date, notes, lines item/qty/unitCost default item.cost), auto `PO-YYYYMMDD-####`; statuses Draft→Ordered→PartiallyReceived/Received/Cancelled. Receive dialog per line (≤ remaining): create `PurchaseReceipt` movements, increase stock, update weighted-average `Item.cost` (`oldStock>0 ? round((oldStock*oldCost + qty*unitCost)/newStock) : unitCost`), update quantities/status/receivedAt; soft delete Draft/Cancelled; audit.
- Wastage: StockActionDialog wastage mode with required reason (Damaged/Expired/Spilled/Lost/Other) + note; creates `Wastage` negative movement and updates stock; movement labels/tones/filters cover new types and show reasons/corrections.
- Cycle counts: create count from All/Category/Selected snapshotting `systemQuantity`; statuses Draft/Counting/Posted/Cancelled; editor sets countedQuantity/note; posting requires all counted, creates `CycleCount` movement for `counted - currentStock`, updates stock, stores variance/post info; audit.
- Reorder: stock rows compute `suggestedQty = max(1, reorderLevel - available)` when `available <= reorderLevel`; low-stock banner + per-row/add-selected “Create PO” prefills draft using default supplier or chosen; dashboard low-stock shows suggested qty/alerts.
- Accept: partial/full receipt updates stock/cost; count posts variance exactly once; wastage reason logged; reorder suggestions usable.

### Phase 3 — Reports, printing, finance

**Task 16. Reports, CSV, profit, collected trend (Req 8, 9, 10)**
- New `modules/reports` + `/modules/laundry/reports` (`reports.view/export`). Pure `reportBuilders.ts`; `lib/csv.ts` with escaping + UTF-8 BOM + Blob download. Filters: date range, bucket Hour/Day/Week/Month, dimension.
- Reports/tabs:
  1. **Sales by period**: non-deleted Pending/Confirmed/Fulfilled/Refunded orders grouped by createdAt; orders, sales (subtotal − discountTotal + shipping, ex-tax), tax, completed refunds by refundedAt, revenue (sales − refunds), collected (captured payments by paidAt − completed refunds), outstanding. CSV.
  2. **Breakdown** dimensions Service/Item/Employee/Customer/Tag/Category: qty, lines, gross, discounts, tax, net, COGS, profit. Employee credits line assignees equally split (unassigned → Unassigned); tags credit full lines per tag (document multi-tag double count); category via catalog. CSV.
  3. **Tax summary**: group by `line.taxRate`; taxable net, tax, gross, totals. CSV.
  4. **Profit**: revenue ex-tax = sales − completed refunds; COGS = `unitCostSnapshot × count` for live non-cancelled lines; gross profit, margin %; summary + by service/item; warn legacy zero-cost snapshots. CSV.
  5. **Collected trend**: buckets Hour/Day/Week/Month over range; captured by method, refunds, net collected; chart + table; CSV.
- Dashboard update: new payment/refund status rules; add money-collected trend buckets (same pure helper) chart/tooltip; low-stock suggestions; overdue count.
- Accept: CSV opens cleanly in Excel; totals reconcile; dimensions include Unassigned/zero rows; trend buckets show money not counts.

**Task 17. Printing receipts, invoices, slips, tags, Z-report (Req 5)**
- Restructure routes: move existing laundry pages and current layout into `(app)`; add `(print)` layout (ThemeProvider + Bootstrap, no shell/nav, print CSS) and `(public)` for tracking; existing URLs unchanged.
- `modules/printing`: `ReceiptView` (80mm thermal: store header/tax ID, order/customer, lines, discounts/tax/shipping, captured payments/deposits/balance, cash tendered/change, cashier, receipt footer), `InvoiceView` (A4 with bill-to, order metadata, full lines, tax breakdown, payments/refunds, terms/footers), `OrderSlipView` (claim stub/two-part: tracking QR, order/customer/contact, due/ETA, line summary + garment tag codes, balance, slip footer), `GarmentTagLabels` (QR tracking + Code128 tag code, store/order/line/size/color), `ZReportView` (snapshot: store, session/actors, payment methods, refunds, expenses, cash movements, sales/tax, expected/counted/variance).
- Print routes: `/modules/laundry/print/receipt/[orderId]`, `/invoice/[orderId]`, `/slip/[orderId]`, `/tags/[orderId]`, `/z-report/[sessionId]`; `?auto=1` invokes `window.print()` once; hide controls in print; page-size CSS.
- Entry points: Order detail Print menu, Orders table actions, payment success “Print receipt”, garment tags, drawer close/history Z-report. No PDF dependency.
- Accept: print preview correct on desktop/mobile; settings/footers/tax/number/QR/tender change appear; Z-report matches drawer snapshot.

**Task 18. Expenses, cash drawer, end-of-day/Z-report (Req 25)**
- New `modules/finance`:
  - `ExpensesPage` `/modules/laundry/expenses` (`finance.expenses`): CRUD/soft delete, date/category/description/amount/method/reference/vendor/notes; categories Supplies/Utilities/Rent/Salaries/Maintenance/Transport/Other; filters/totals/CSV; audit.
  - `CashDrawerPage` `/modules/laundry/cash-drawer` (`finance.drawer`): open session with float (only one Open allowed), live summary, manual CashIn/CashOut with reason, close with counted cash/notes, history. Payments are not blocked when no drawer open.
  - Pure `computeDrawerSummary(session, data, asOf)`: window `[openedAt, closedAt ?? now]`; expected cash = opening float + captured Cash payments (`paidAt` in window) − completed refunds on Cash payments (`refundedAt`) − non-deleted Cash expenses (`expenseAt`) + Cash package sales/subscription billings + CashIn − CashOut; voided/authorized/pending/StoreCredit/Loyalty excluded from cash. Non-cash shown separately. Closing stores expected/counted/variance/snapshot; cannot double close.
  - UI cards, movement tables, close dialog showing live expected + variance, history with print Z-report/CSV; open-session status on dashboard optional.
- Accept: each cash event counted once in its window; close freezes snapshot; variance = counted − expected; Z-report matches; audit complete.

### Phase 4 — UX/admin

**Task 19. Bulk selection and bulk actions (Req 23)**
- Extend `ResponsiveDataTable` with controlled selection (`selectable`, `selectedIds`, `onSelectionChange`, optional `bulkActions`); DataGrid checkbox selection + controlled model; mobile cards get checkbox + select-all page checkbox; `BulkActionBar` shows count/actions/clear; selection clears when rows disappear.
- Actions: Orders — export CSV, bulk cancel eligible (preview + partial-result notify), bulk soft delete Draft/Cancelled, bulk add/remove tags. Customers — export, bulk archive. Catalog Services/Items — activate/deactivate, archive, set category, export. Inventory Stock — export, add selected to new PO draft. Trash — bulk restore/purge.
- Bulk services return `{ succeededIds, skipped: [{id, reason}] }`; notify results; normal audit per item.
- Accept: desktop/mobile selection and bulk actions work; permission-gated; partial failures reported.

**Task 20. Global search (Req 24)**
- `GlobalSearch` in `LaundryTopBar` + `/scan` behavior: debounced search over non-deleted Orders (number, customer, trackingToken, garment tag), Customers (name/email/contacts), Items (name/SKU/description), plus Services and garment tags; grouped results with subtitle/href; keyboard navigation, Ctrl/Cmd+K, Escape; mobile icon opens dialog; exact code matches order/tag first.
- Support `?q=` seed on Orders/Customers/Catalog; clicking opens order detail, customer detail, catalog filtered. Accept: searches all required entities anywhere, respects deletedAt, accessible.

**Task 21. Activity log polish / task history (Req 26)**
- Finish `/activity` filters (actor from users + legacy, module, action, date range, search) and tabs All activity / Task queue history / Order events; task view shows line status/assignment events with line/order links and actor; CSV optional. Ensure order/task history displays actors and payment/refund/stock events.

**Task 22. Soft-delete restore / Trash (Req 27)**
- Convert `removeLine` to soft delete (set line deletedAt, detach line discounts, recalc; hide everywhere; restore only when parent Draft). Ensure all new deletable stores have deletedAt; deleted records excluded from pickers/reports/dashboards.
- `trashService` registry (store, label, title/subtitle, restore hook, purge policy): restore clears deletedAt, recomputes cleared unique keys (`skuKey`, `codeKey`, `nameKey`, etc.) with conflict check; restore order lines only for Draft orders; restore all top-level soft-deletable entities without auto-activation side effects (isActive stays as stored). Purge (permanent, `trash.manage`) deletes only when no active dependents (customer with active orders, employee with assignments, item/service used by active orders/recipes, order with payments/refunds, last SystemAdmin); report blockers; delete owned child rows when safe; audit.
- `TrashPage` `/modules/laundry/trash` (`trash.view/manage`): list grouped/types, filter type/search/date, deletedAt, restore/purge with confirms + blockers; bulk via Task 19. Archive/delete dialogs note recoverability.
- Accept: deleted entities disappear and appear in Trash; restore succeeds or shows conflict; unsafe purge blocked; no silent data loss.

**Task 23. Navigation, routes, permissions polish (supports all)**
- `shared/navigation.ts`: optional `permission` per item. Groups: Overview (Dashboard); Operations (Orders, Fulfillment, Customers, Employees, Machines); Catalog; Stock (Inventory); Pricing (Discounts, Loyalty & Packages); Finance (Payments, Expenses, Cash Drawer, Reports); Administration (Users & Roles, Activity Log, Settings, Trash). Sidebar filters by permissions; wire new routes under `(app)`, print/public routes; export new components/types in `modules/laundry/index.ts`.
- Apply `RequirePermission`/`usePermission` to pages and actions; seed roles with sensible defaults (Manager broad, Cashier sales/payments/request refunds, Technician fulfillment/inventory view/machines) and SystemAdmin bypass. Responsive pass on topbar, Kanban, bulk bars, print/public isolation.

---

## Validation plan

Run after implementation: `bun run typecheck`, `bun run lint`, `bun run build`.

Manual smoke checks (fresh DB + upgraded v3 DB):

1. **Upgrade/seed**: v3 DB migrates; settings/roles/superadmin exist; old order events show System actor; unique numbers/tokens; fresh demo seed loads; default user is superadmin.
2. **Auth/RBAC**: Login As switches actor; SystemAdmin bypasses; restricted user loses nav/routes/actions and service calls fail clearly; create/edit user & role; last SystemAdmin protected; audit actor recorded.
3. **Payments**: deposit; cash tender/change; pending/authorized capture/void; void & recollect; refund request → approve → complete/reject; totals/outstanding/dashboard update; permissions enforced.
4. **Stock**: confirm order with service consumption + item sale → cancel restores stock with reversal movements; cancel line reverses only that line; legacy cancelled order “Restore stock” idempotent; discount usage released; reopen + confirm posts consumption again once.
5. **Convenience**: reorder/duplicate create drafts correctly; reopen works only when allowed; discount code lookup, auto promo sync, non-stackable override reason, automatic removal reason/suppression.
6. **Ops**: confirm estimates → due/ETA; board transitions/timers/overdue; line-level employee assignment shows in fulfillment/reports; confirm creates garment tags; defects/stains/issues with actor; QR public tracking page; barcode/scan lookup; customer detail LTV/outstanding; loyalty/package/subscription flows; categories/costs; machine assignment/release; supplier/PO receipt stock+cost; cycle count; wastage; reorder suggestion to PO.
7. **Reports/finance**: each report tab matches data and CSV opens cleanly; profit uses cost snapshots; collected trend shows money; receipts/invoices/slips/tags/Z-report print correctly; open/close drawer, cash in/out, expenses, expected/variance snapshot.
8. **UX/admin**: bulk selection/actions on desktop + mobile; global search orders/customers/items/tags; activity filters/actors; Trash restore/blocked purges; existing orders/customers/catalog/inventory flows regression-checked.

### Out of scope
Real authentication/passwords, real payment gateway/email/SMS, multi-currency, multi-branch, PWA/backup, automatic subscription charging, drag-and-drop Kanban dependency.

