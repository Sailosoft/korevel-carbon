## Laundry module review

I reviewed `src/modules/laundry` (9 modules, schema v3, \~50 UI files) plus the routes under `src/app/modules/laundry`. Below is what exists today and what is still missing, with evidence from the source.

### What is already implemented

| Area        | Status                                                                                                                             |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Orders      | Draft → Pending → Confirmed → Fulfilled, cancel, delete, per-line status, history, notes, tags, teams, discounts, payments/refunds |
| Catalog     | Services with recipes (consumables), items, stock quantity, reorder level, archive/activate                                        |
| Inventory   | Stock on hand/reserved/available, restock, adjustment, movement ledger, recipes view                                               |
| Fulfillment | Line-level queue filtered by status/customer/employee/tag/date, bulk order team assignment                                         |
| Customers   | Multiple contacts (one main) and multiple addresses (one primary)                                                                  |
| Employees   | CRUD, active flag, order assignment counts                                                                                         |
| Discounts   | Percentage/fixed, order/line/service/item scopes, validity, usage limit                                                            |
| Payments    | Multi-payment per order, refunds, ledger, outstanding calculation                                                                  |
| Dashboard   | Today KPIs, status counts, orders/payments bar chart (today/week/month), recent orders, low stock                                  |
| UX          | Responsive DataGrid + mobile cards, offline IndexedDB (Dexie), seed data, snackbar                                                 |

---

## Missing features (prioritized)

### P0 — needed for a real counter/operations workflow

1. **Backup / restore / export-import of the database**
   The app is offline-first but there is no way to export or import IndexedDB data. One browser clear = all orders lost. Nothing in `db/`, `stores/`, or `shared/` does this.
2. **PWA / offline app shell**
   Data is offline, but the *app itself* is not. `public/` only has SVGs and there is no manifest or service worker, so it cannot be installed or cold-start without a network connection.
3. **Authentication, users, roles, and audit actor**
   There is no login or permission model. Every order event is anonymous (`OrderEvent` has no `userId` — `db/types.ts:110-116`), so history cannot answer “who did this?”.
4. **Receipt / invoice / order-slip printing**
   No print view, PDF, or ticket layout anywhere in the module. This is a core laundry counter action (receipt, claim stub, garment tag).
5. **Pickup/delivery workflow**
   `shippingFee` is a manual number (`OrderSettingsDialog`), and the customer’s primary address is only *displayed* in `NewOrderDialog.tsx:97-110` — the order does not store an address, delivery/pickup flag, schedule, rider, or delivery status. `Order` has no address or channel field (`db/types.ts:168-186`).
6. **Payment completeness**
   - No cash-tendered/change calculation (`PaymentDialogs.tsx` caps at outstanding only).
   - No deposit/authorization/pending flow even though `PaymentStatus` defines them (`db/types.ts:21-27`).
   - No payment void/void-and-recollect.
   - Refund approval is missing: `RefundStatus` defines `Requested | Approved | Rejected` (`db/types.ts:29`), but `refundPayment` always writes `Completed` immediately (`paymentService.ts:128`).
7. **Cancel/void should restore stock or link to correction**
   `cancelOrder` explicitly does not restore stock (`orderService.ts:299-381`), and the UI tells the user to make a manual adjustment (`OrderDetailPage.tsx:495`). That leaves inventory and refunds disconnected.

---

### P1 — operational depth and revenue control

1. **Reports and exports**
   There is no Reports module and no CSV/PDF/Excel export. You cannot produce sales by day/period, by service/item/employee/customer/tag, tax summary, or profit. The Payments page is a read-only list (`PaymentsPage.tsx`), and the dashboard only counts orders/payments, not money collected per trend bucket.
2. **Cost/profit tracking**
   `Item` has a selling `value` but no cost field (`db/types.ts:151-166`), so margin/profit reporting is impossible.
3. **Settings / configuration module**
   - Currency is hardcoded to PHP (`lib/money.ts:1`, `validation.ts:55`).
   - Default tax is hardcoded to 0 (`lib/money.ts:3`).
   - Order prefix is hardcoded `LND-` (`orderNumber.ts:4-9`).
   - No store name/address, receipt footer, tax rules, or numbering settings.
   - There is no `settings` route under `src/app/modules/laundry`.
4. **Line-level employee assignment**
   Employees are assigned to the *order* (`AssignEmployeesDialog` → `orderEmployees`), not to individual service lines. Fulfillment shows the order team, so you cannot track “who washed this specific line”.
5. **Queue/Kanban, timers, and ETA**
   `Service.estimatedMinutes` exists and is displayed in the catalog table, but is never used for due times or scheduling. Fulfillment is a flat table with no board view, timers, or SLA/overdue highlighting.
6. **Garment-level tracking / barcode / QR**
   `OrderLine` tracks a `count` only (`db/types.ts:213-233`). There is no per-piece record, garment tag/QR, barcode scanning, defect photo, or stain notes. This is a common laundry requirement and also enables customer self-tracking.
7. **Customer notifications and self-service tracking**
   No SMS/email/WhatsApp hooks and no “ready for pickup” reminder. There is no public order status page or QR tracking link.
8. **Customer profile depth**
   `Customer` has only `name` (`db/types.ts:39-45`). No email, birthday, notes, lifetime value, outstanding balance, package/credit balance, or per-customer order history page. The customers table stops at contact/address.
9. **Loyalty / prepaid packages / subscriptions**
   No points, wash packages, prepaid credits, or membership pricing.
10. **Catalog structure**
    No categories/grouping for services or items (`catalog/types.ts`), no cost price, supplier, or unit conversion (items support `ml/l/g/kg/pcs` but there is no conversion between them).
11. **Machines / equipment**
    No washer/dryer register, capacity, maintenance, or assignment to orders.
12. **Physical inventory count and purchasing**
    Inventory supports restock and manual adjustment, but no cycle count, purchase orders/suppliers, wastage reasons, or reorder suggestions/alerts.
13. **Order convenience**
    No repeat/reorder, duplicate order, or reopen. Discounts must be picked from a list — there is no code entry field (`ApplyDiscountDialog`), no stacking rules, no automatic promotions, and no manual-override reason.

---

### P2 — scale and quality

1. **Bulk selection and bulk actions** in tables (`ResponsiveDataTable` has pagination but no `checkboxSelection`).
2. **Global search** across orders/customers/items.
3. **Multi-branch / multi-location** (no branch/location fields anywhere).
4. **Expense tracking, cash drawer, and end-of-day/Z-report** (no expense store).
5. **Task/queue history with per-user audit and filterable activity log** (events are generic strings).
6. **Soft-delete restore / trash** (records are soft-deleted, but there is no restore UI).
7. **Tests and resilience**: no `*.test.*` / `*.spec.*` files, no error boundaries, no data-integrity/regression coverage.
8. **Accessibility and i18n**, especially for phone use at the counter.



---

## Data-model gaps behind those features

These are the concrete schema changes most of the above depend on:

- `Order`: `addressId`/address snapshot, `channel` (WalkIn/Pickup/Delivery), `scheduledAt`, `deliveryStatus`, `branchId`.
- `OrderLine`: per-piece/garment records, `assignedEmployeeId`, `notes`, `photoUrl`, `barcode`.
- `Customer`: `email`, `birthday`, `notes`, `creditBalance`, `loyaltyPoints`.
- `Employee`: linked `userId`/role.
- `Item`: `cost`, `categoryId`, `supplierId`.
- `Service`: `categoryId`, `rushFee`.
- New stores: `users`, `settings`, `expenses`, `machines`, `suppliers`, `purchaseOrders`, `stockCounts`, `notifications`.
- `OrderEvent`: `actorId` and `actorName`.

---

## Suggested next three sprints

1. **Protect the data and the counter**: backup/restore export, PWA shell, receipt/order-slip printing, settings (tax/currency/prefix).
2. **Close the money loop**: payment deposits/void/cash-change, refund approval workflow, stock restoration on cancel, reports + CSV export.
3. **Operational depth**: pickup/delivery with address snapshot, customer notifications/tracking link, line-level assignment + Kanban/ETA, customer profile/history.

Note: because `AGENTS.md` describes this as a mock-up application, items like authentication, cloud sync, and multi-branch may be intentionally out of scope. Even for a demo, the P0 items above (backup/export, printing, delivery, payment lifecycle, stock-on-cancel) are what separate a convincing laundry ops demo from a CRUD prototype.
