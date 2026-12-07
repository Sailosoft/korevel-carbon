---------
Agents:
---------
# Intent

Business domain: a laundry service management app (mockup, offline-first, DexieJS persistence, MUI UI).
Primary user flows:

1. Register a customer and their contact numbers.
2. Maintain a catalog of services (wash/dry/fold, full load, etc.) and a separate catalog of physical item stock (detergents, softener, bags, hangers).
3. Configure which items each service consumes, so a service can deduct stock when it is carried out.
4. Create an order for a customer, add service lines and any additional item lines alongside them, apply discounts, and confirm it.
5. Track order and line progress through the laundry lifecycle.
6. Collect payments against an order and issue refunds where needed.
7. Keep historical orders financially accurate even after catalog prices change.

Non-goals (for this mockup): real payment gateway integration, full warehouse inventory accounting, multi-branch/multi-tenant support, staff scheduling and booking slots, supplier purchase orders, and reporting/analytics.

# Plan

1. Define the domain model and invariants (this document).
2. Map the model to Dexie tables and versioned schema (see Specification).
3. Build the customer module (Customer + CustomerContact CRUD, main-contact rule).
4. Build the catalog module with two distinct entities: `Service` and `Item`.
5. Build service consumption (ServiceConsumable) so services know their required items.
6. Build the order module (Order + OrderLine with price/tax snapshots and computed totals).
7. Build the discount module (Discount definitions plus AppliedDiscount join records).
8. Build the payment/refund module (Payment, Refund, paid/refunded totals).
9. Build the inventory module (Item stock, StockMovement ledger, service consumption posting).
10. Build order and line status transitions with timestamps.
11. Wire routing in `src/app` to modules under `src/modules/*`, sharing UI in `src/shared`.

# Modules

| Module    | Path                   | Responsibility |
| --------- | ---------------------- | -------------- |
| customers | `src/modules/customers` | Customer, CustomerContact, main-contact rule |
| catalog   | `src/modules/catalog`   | Service and Item catalogs, pricing, active flags |
| inventory | `src/modules/inventory` | Item stock, ServiceConsumable recipes, StockMovement ledger |
| orders    | `src/modules/orders`    | Order, OrderLine, status transitions, totals |
| discounts | `src/modules/discounts` | Discount definitions, scoping, AppliedDiscount |
| payments  | `src/modules/payments`  | Payment, Refund, balances |
| dashboard | `src/modules/dashboard` | Read-only rollups over orders and stock |

Shared UI, hooks, and the Dexie instance live in `src/shared`. Routing only lives in `src/app` and imports module entry points.

# Specification

## Conventions

- Money: store as `decimal(18,2)` (Dexie: `number`), never `string`. Every monetary entity carries an ISO 4217 `Currency` code; snapshots copy the order currency so historical totals stay reproducible. Minor-unit integers are an acceptable alternative but must be consistent across the model.
- Identity: `Id` is `guid`.
- Audit: all mutable entities carry `CreatedAt`, `UpdatedAt` (datetime), and `DeletedAt?: datetime` for soft deletes. Reads exclude rows where `DeletedAt` is set.
- Snapshots: values copied onto OrderLine at placement time are immutable once the order leaves `Draft`.
- Naming: `XxxId` fields are foreign ids; relations are declared both directions where meaningful.

## Domain split: Service vs Item

`Service` and `Item` are separate entities, not one `Product` with a type enum.

- A `Service` is labour sold to the customer (full load wash, dry clean, ironing). It has a sell price, no stock, and may consume items through a recipe.
- An `Item` is a physical good with stock, a unit of measure, and a sell price. Items can be sold on an order as add-ons and can be consumed by services.
- `ServiceConsumable` is the recipe edge: how much of an item one unit of a service uses.

## Business rules / invariants

- BR-1: An `Order` may have zero `OrderLine`s only while `Status = Draft`. Transitioning to `Pending` or later requires at least one line.
- BR-2: `OrderLine` is polymorphic but explicit: `LineType = Service` requires `ServiceId` and no `ItemId`; `LineType = Item` requires `ItemId` and no `ServiceId`; `LineType = Custom` requires neither and a non-empty `Description`. Exactly one shape per line.
- BR-3: Any active `Item` may be added to an order as an additional item line alongside service lines ("add-on"). Add-on lines are normal `LineType = Item` lines and do not trigger any service recipe.
- BR-4: A `Customer` has at most one `CustomerContact` with `isMain = true`. Setting a new main contact clears the previous one.
- BR-5: Order totals are derived, never hand-entered:
  `Subtotal = SUM(OrderLine.LineTotal)`
  `Total = Subtotal - DiscountTotal + TaxTotal + ShippingFee`
  `OrderLine.LineTotal = (UnitPriceSnapshot * Count) - DiscountAmount + TaxAmount`
  and `Order.Value` is retired in favour of `Order.Total`.
- BR-6: `Order.Status` follows `Draft -> Pending -> Confirmed -> Fulfilled`, with `Cancelled` reachable from `Draft/Pending/Confirmed` and `Refunded` reachable only from `Fulfilled` (or `Confirmed` with a full refund). No other transitions are allowed.
- BR-7: `OrderLine.Status` follows `Received -> InProgress -> Ready -> Delivered`, with `Cancelled` reachable before `Delivered`. Item lines may go straight from `Received` to `Delivered`.
- BR-8: All money on an `Order` and its children uses `Order.Currency`. Mixed-currency lines are rejected.
- BR-9: A `Discount` is applicable only when `IsActive = true`, `now` is within `[ValidFrom, ValidTo]`, and `UsedCount < UsageLimit` when `UsageLimit` is set. Applying it creates an `AppliedDiscount` record capturing the actual `Amount` taken off.
- BR-10: `AppliedDiscount` targets exactly one of `OrderId` or `OrderLineId` (XOR), matching the discount's `AppliesTo` scope.
- BR-11: A `Refund` belongs to a `Payment` and its `Amount` may not exceed that payment's remaining unrefunded amount. `Payment.Status` becomes `PartiallyRefunded` or `Refunded` accordingly.
- BR-12: `Payment.Amount` sums toward the order's paid total; partial payments are allowed and the app must surface any outstanding balance.
- BR-13: Service consumption is posted when a service line transitions `InProgress -> Ready`: for each `ServiceConsumable` of the line's service, deduct `Consumable.Quantity * OrderLine.Count` from `Item.StockQuantity` and write a `StockMovement` with `Type = ServiceConsumption`, `SourceLineId`, and `Quantity` as a negative delta. A line already posted must never post twice.
- BR-14: The `InProgress -> Ready` transition is blocked when any required consumable would drive `Item.StockQuantity` below zero, unless the order carries an explicit `AllowNegativeStock` override, which is recorded on the movement.
- BR-15: Cancellation before consumption releases reservations. Cancellation or compensation after consumption does not silently restore stock; it requires a manual `Adjustment` movement.
- BR-16: Item add-on lines reduce stock only when they move to `Delivered`, posting a `StockMovement` with `Type = Sale`. They never touch service recipes.
- BR-17: `ServiceConsumable` rows are unique per `(ServiceId, ItemId)`.
- BR-18: `OrderNumber`, `Discount.Code`, `Service.Sku`, and `Item.Sku` (when set) are unique among non-deleted rows.
- BR-19: Soft deletes cascade logically: a deleted `Order` hides its lines, payments, and applied discounts; a deleted `Customer` does not delete its orders; a deleted `Item` is retained for historical movements but cannot be sold or consumed again.

## Persistence notes (Dexie)

- One table per entity below; indexes on foreign ids (`OrderId`, `CustomerId`, `ServiceId`, `ItemId`, `DiscountId`, `PaymentId`), on `OrderNumber`/`Code`/`Sku` (unique), and on `Status`.
- Totals are stored (denormalized) for cheap list rendering but recomputed and validated on every mutation.
- `StockMovement` is append-only; `Item.StockQuantity` is the cached balance.

```xml
<Models>

<Order>
Id: guid
OrderNumber: string - unique order number
CustomerId: foreignId
Status: enum - OrderStatus(Draft, Pending, Confirmed, Fulfilled, Cancelled, Refunded)
Currency: string - ISO 4217 code
Subtotal: decimal - sum of OrderLine.LineTotal
DiscountTotal: decimal - sum of AppliedDiscount amounts on this order
TaxTotal: decimal - sum of OrderLine.TaxAmount
ShippingFee: decimal
Total: decimal - Subtotal - DiscountTotal + TaxTotal + ShippingFee
AllowNegativeStock: bool - explicit override, defaults false
Notes: string?
ConfirmedAt: datetime?
FulfilledAt: datetime?
CancelledAt: datetime?
CreatedAt: datetime
UpdatedAt: datetime
DeletedAt: datetime?

<Relation>
CustomerId: BelongsTo Customer
OrderLines: HasMany OrderLine
Payments: HasMany Payment
Refunds: HasMany Refund
AppliedDiscounts: HasMany AppliedDiscount
</Relation>
</Order>

<OrderLine>
Id: guid
OrderId: foreignId
LineType: enum - OrderLineType(Service, Item, Custom)
ServiceId?: foreignId - set only when LineType=Service
ItemId?: foreignId - set only when LineType=Item
Description: string - snapshot of service/item name or custom description
Count: number - quantity ordered, must be > 0
UnitPriceSnapshot: decimal - catalog price at order placement
DiscountAmount: decimal - amount discounted on this line
TaxRate: decimal - tax rate snapshot at order placement
TaxAmount: decimal - computed from rate and net line value
LineTotal: decimal - (UnitPriceSnapshot * Count) - DiscountAmount + TaxAmount
Currency: string - must equal Order.Currency
Status: enum - OrderLineStatus(Received, InProgress, Ready, Delivered, Cancelled)
ConsumptionPostedAt: datetime? - set once service consumption is posted
CreatedAt: datetime
UpdatedAt: datetime
DeletedAt: datetime?

<Relation>
OrderId: BelongsTo Order
ServiceId?: BelongsTo Service
ItemId?: BelongsTo Item
AppliedDiscounts: HasMany AppliedDiscount
</Relation>
</OrderLine>

<Service>
Id: guid
Sku?: string - unique when set
Name: string
Description: string?
Value: decimal - service sell price used to seed UnitPriceSnapshot
Currency: string - ISO 4217 code
EstimatedMinutes: number? - duration hint for the UI
IsActive: bool
CreatedAt: datetime
UpdatedAt: datetime
DeletedAt: datetime?

<Relation>
OrderLines: HasMany OrderLine
Consumables: HasMany ServiceConsumable
</Relation>
</Service>

<ServiceConsumable>
Id: guid
ServiceId: foreignId
ItemId: foreignId
Quantity: decimal - item base units consumed per 1 unit of the service
CreatedAt: datetime
UpdatedAt: datetime

<Relation>
ServiceId: BelongsTo Service
ItemId: BelongsTo Item
</Relation>
</ServiceConsumable>

<Item>
Id: guid
Sku?: string - unique when set
Name: string
Description: string?
Unit: enum - ItemUnit(ml, l, g, kg, pcs)
Value: decimal - item sell price
Currency: string - ISO 4217 code
StockQuantity: decimal - cached balance in Unit
ReorderLevel: decimal? - optional low-stock threshold
IsActive: bool
CreatedAt: datetime
UpdatedAt: datetime
DeletedAt: datetime?

<Relation>
OrderLines: HasMany OrderLine
ConsumedByServices: HasMany ServiceConsumable
StockMovements: HasMany StockMovement
Discounts: HasMany Discount - via DiscountItem
</Relation>
</Item>

<Customer>
Id: guid
Name: string
CreatedAt: datetime
UpdatedAt: datetime
DeletedAt: datetime?

<Relation>
CustomerContacts: HasMany CustomerContact
Orders: HasMany Order
</Relation>
</Customer>

<CustomerContact>
Id: guid
CustomerId: foreignId
ContactNumber: string
isMain: bool - at most one true per customer
CreatedAt: datetime
UpdatedAt: datetime

<Relation>
CustomerId: BelongsTo Customer
</Relation>
</CustomerContact>

<Discount>
Id: guid
Code: string - unique
Name: string
Type: enum - DiscountType(Percentage, FixedAmount)
Amount: decimal? - required for FixedAmount
Percentage: decimal? - required for Percentage, 0-100
AppliesTo: enum - DiscountScope(Order, OrderLine, Service, Item)
ValidFrom: datetime
ValidTo: datetime
UsageLimit: number? - null means unlimited
UsedCount: number
IsActive: bool
CreatedAt: datetime
UpdatedAt: datetime
DeletedAt: datetime?

<Relation>
AppliedDiscounts: HasMany AppliedDiscount
Services: HasMany Service - via DiscountService
Items: HasMany Item - via DiscountItem
</Relation>
</Discount>

<DiscountService>
Id: guid
DiscountId: foreignId
ServiceId: foreignId

<Relation>
DiscountId: BelongsTo Discount
ServiceId: BelongsTo Service
</Relation>
</DiscountService>

<DiscountItem>
Id: guid
DiscountId: foreignId
ItemId: foreignId

<Relation>
DiscountId: BelongsTo Discount
ItemId: BelongsTo Item
</Relation>
</DiscountItem>

<AppliedDiscount>
Id: guid
DiscountId: foreignId
OrderId?: foreignId
OrderLineId?: foreignId - exactly one of OrderId / OrderLineId is set
Amount: decimal - actual amount taken off
Currency: string
AppliedAt: datetime
CreatedAt: datetime

<Relation>
DiscountId: BelongsTo Discount
OrderId?: BelongsTo Order
OrderLineId?: BelongsTo OrderLine
</Relation>
</AppliedDiscount>

<Payment>
Id: guid
OrderId: foreignId
Method: enum - PaymentMethod(Cash, Card, BankTransfer, EWallet)
Amount: decimal
Currency: string - must equal Order.Currency
Status: enum - PaymentStatus(Pending, Authorized, Paid, Failed, PartiallyRefunded, Refunded)
TransactionReference: string?
PaidAt: datetime?
CreatedAt: datetime
UpdatedAt: datetime

<Relation>
OrderId: BelongsTo Order
Refunds: HasMany Refund
</Relation>
</Payment>

<Refund>
Id: guid
PaymentId: foreignId
OrderId: foreignId
Amount: decimal - must not exceed payment's unrefunded balance
Reason: string?
Status: enum - RefundStatus(Requested, Approved, Completed, Rejected)
RefundedAt: datetime?
CreatedAt: datetime
UpdatedAt: datetime

<Relation>
PaymentId: BelongsTo Payment
OrderId: BelongsTo Order
</Relation>
</Refund>

<StockMovement>
Id: guid
ItemId: foreignId
OrderId?: foreignId
SourceLineId?: foreignId - OrderLine that caused the movement
Type: enum - StockMovementType(Reservation, Release, ServiceConsumption, Sale, Adjustment, Restock)
Quantity: decimal - signed delta in the item's Unit
AllowNegativeOverride: bool - true when BR-14 override was used
Note: string?
CreatedAt: datetime

<Relation>
ItemId: BelongsTo Item
OrderId?: BelongsTo Order
SourceLineId?: BelongsTo OrderLine
</Relation>
</StockMovement>

</Models>
```

## Open questions

- Should the app enforce single-currency globally, simplifying `Currency` to a tenant setting?
- Should a service recipe support unit conversion (e.g. recipe in grams, stock in litres) or require identical units per item?
- Should suggested/recommended add-on items be modelled per service, or is any active item selectable?
- Are partial payments and split payments required in the mockup, or is one payment per order sufficient?
