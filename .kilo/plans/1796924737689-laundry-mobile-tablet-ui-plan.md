# Laundry Module — Mobile & Tablet UI/UX Plan

## Goal

Make `src/modules/laundry` fully usable on phones and tablets while preserving the current desktop experience. This is a UI/UX-only change: no Dexie schema, service, validation, or business-logic changes.

## Agreed decisions

- **Phones (<600px):** data tables become compact record cards with a per-card overflow action menu.
- **Tablets (>=600px):** keep `DataGrid` tables, but use breakpoint-specific column visibility so essential columns and actions fit without horizontal scrolling. Laptop/desktop keeps the full grid.
- **Navigation:** replace the floating menu FAB with a sticky top AppBar + hamburger on screens below `md` (900px). Keep the temporary Drawer. Keep the permanent sidebar at `>=md`.
- **Dialogs:** long form dialogs open full-screen on phones; short confirm/payment dialogs stay centered. Tablet and desktop keep the current centered dialogs.
- **No new dependencies.** Use existing MUI / MUI X packages.

## Breakpoint contract

Use MUI defaults:

| Range | Name | Experience |
|---|---|---|
| `<600px` | phone (`xs`) | AppBar + drawer; card lists for tables; full-screen form dialogs |
| `600–899px` | tablet portrait (`sm`) | AppBar + drawer; DataGrid with reduced columns |
| `900–1199px` | tablet landscape (`md`) | Permanent sidebar; DataGrid with medium column set |
| `>=1200px` | laptop/desktop (`lg+`) | Full DataGrid; full column set |

Content width target for tablet layout: **fit the grid inside ~700px** (768px viewport minus padding, or 1024px minus the 260px permanent sidebar). If a column set still overflows, hide the next lowest-priority column rather than adding a sticky/pinned action column (column pinning is not available in the community DataGrid).

## Current-state findings

1. `shared/components/LaundryAppShell.tsx`
   - Compact navigation is only a fixed bottom-left `Fab`; it overlaps content and has no page header.
   - `Container` uses fixed `py: 4`; main uses `minHeight: 100vh` (not `100dvh`).
   - No safe-area handling.
2. Tables (`OrdersTable`, `OrdersPage`, `FulfillmentTable`, `CustomersTable`, `ServicesTable`, `ItemsTable`, `DiscountsTable`, `EmployeesTable`, `StockTable`, `MovementsTable`, `PaymentLedgerTable`)
   - Fixed heights (560–620px) on every size.
   - Wide fixed-width columns; the action column is far off-screen on phones and narrow tablets.
   - Repeated `SectionCard > Box > DataGrid` boilerplate.
3. `shared/components/PageHeader.tsx`
   - Always uses `h4` (too large on phones); actions wrap but do not adapt.
4. `shared/components/FormDialog.tsx`
   - Always centered, even for long forms on phones; action buttons stay in a desktop row.
5. `modules/orders/components/OrderDetailPage.tsx`
   - Header renders status chip + 3 buttons; action row renders up to 4 more buttons. Crowded on phones.
6. `modules/dashboard/components/DashboardPage.tsx`
   - Chart uses fixed `height={320}` and fixed margins; no legend; toggle group does not adapt.
7. `modules/customers/components/CustomerDialog.tsx`
   - Contact rows are forced `direction="row"`; cramped on narrow phones.
8. `modules/laundry/theme.ts`
   - No shared responsive grid styles or touch-target minimums.
9. `src/app/modules/laundry/layout.tsx`
   - No Next.js `viewport` export (`viewportFit`, `interactiveWidget`, theme color).

## Implementation tasks

### 1. Foundations

1. **Add a laundry-scoped viewport export** in `src/app/modules/laundry/layout.tsx`:
   - `width: "device-width"`, `initialScale: 1`, `viewportFit: "cover"`, `interactiveWidget: "resizes-content"`, `themeColor: "#eef7f5"`.
   - Keep the existing metadata export.
2. **Extend `theme.ts`:**
   - Export a shared `LAUNDRY_DATA_GRID_SX` (border 0, transparent background, cell focus rule, responsive font size, cell padding, header/row minimum heights).
   - Add touch-target overrides for mobile: `MuiButton` and `MuiToggleButton` min height 44 at `<sm`; `MuiMenuItem` min height 44; `MuiIconButton` comfortable padding.
   - Add responsive `MuiDialogTitle` sizing and `MuiDialogActions` gap.
   - Keep the current glass/translucent visual language.
3. **Add shared responsive primitives** under `src/modules/laundry/shared/components/`:
   - `ResponsiveDataTable.tsx` — owns the `SectionCard`, selects card list vs `DataGrid`, applies column visibility, loading, empty state, pagination, and shared grid styles.
   - `MobileRecordCard.tsx` — compact card shell with `primary`, `secondary`, `status`, `meta`, `trailing`, and `actions` slots.
   - `MobileActionMenu.tsx` — `MoreVert` icon button + `Menu` with icon+label actions; manage `anchorEl` locally.
   - `TableSkeleton.tsx` — skeleton cards/rows shown until the client breakpoint resolves.
4. **Add `src/modules/laundry/hooks/useResponsiveBreakpoint.ts`:**
   - Return `{ mounted, isPhone, isTablet, isMedium, isDesktop }` using `useMediaQuery`.
   - Do not evaluate layout before `mounted` to avoid SSR/hydration flashes.

### 2. App shell and navigation

1. **`LaundryAppShell.tsx`:**
   - Remove the `Fab` block entirely.
   - Keep the permanent Drawer for `>=md` and the temporary Drawer below `md`.
   - Add a sticky `AppBar` inside the main column, visible only below `md`:
     - Menu `IconButton` (`aria-label="Open navigation"`).
     - Brand tile “L” + “Laundry Ops”.
     - Optional current-section label derived from `LAUNDRY_NAV_GROUPS` and `usePathname`.
   - Main column:
     - `minHeight: "100dvh"`, `minWidth: 0`, `overflowX: "hidden"`.
     - `Container maxWidth="xl"` with `px: { xs: 2, sm: 3 }`, `py: { xs: 2.5, sm: 3, md: 4 }`, and bottom safe-area padding.
   - Add `pb: "env(safe-area-inset-bottom)"` spacing so the snackbar does not cover content.
2. **Drawer paper:**
   - `height: "100dvh"` for both drawers.
   - Temporary drawer width: `min(86vw, 300px)` on phones, 260px on tablet.
   - Add top/bottom safe-area padding.
3. **`LaundrySidebarContent.tsx`:**
   - Keep the existing collapse behavior and persisted `sidebarCollapsed` state.
   - Ensure nav rows remain at least 44px tall and add safe-area padding to the header/footer.
4. **`LaundrySnackbar.tsx`:**
   - Keep bottom-center anchoring; add bottom safe-area offset and `maxWidth: calc(100vw - 32px)` on phones.
   - Ensure it never sits under/over the navigation.

### 3. Responsive table system

`ResponsiveDataTable` props:

- `rows`, `columns`, `getRowId`, `loading`, `emptyState`
- `renderMobileCard(row)`
- `columnVisibility: { sm?, md?, lg? }`
- `height` (grid), `autoHeight`, `hideFooter`, `pageSizeOptions`, `density`

Behavior:

- **Phone:** render `Stack` of `MobileRecordCard`s with client-side pagination (10 per page, MUI `Pagination`), a skeleton while loading, and the existing `EmptyState` when empty.
- **Tablet/desktop:** render one `DataGrid` with:
  - `columnVisibilityModel` selected from `columnVisibility` based on `isDesktop` → `lg`, `isMedium` → `md`, otherwise `sm`.
  - Shared `LAUNDRY_DATA_GRID_SX`.
  - Grid height `clamp(360px, calc(100dvh - 320px), 640px)` so tablet landscape and laptops do not force a huge scroll.
  - Existing pagination options and action column.
- **Hydration:** render `TableSkeleton` until `useResponsiveBreakpoint().mounted`; never render the wrong layout first.
- Refactor each table to pass an `emptyState` node and a `renderMobileCard`; remove repeated `SectionCard` wrappers.

### 4. Table migrations

For each table:

- Define the phone card content.
- Define `columnVisibility` for `sm` and `md`.
- Tune widths to fit the ~700px tablet target; prefer `flex + minWidth` for the primary text column and compact fixed widths for status/amount/action columns.
- Use `GridActionsCellItem` actions in the overflow menu on phones.
- Keep current click/navigation behavior (clicking the primary label opens the record).

| Table | Phone card content | `sm` keep | Add at `md` | Add at `lg` |
|---|---|---|---|---|
| `OrdersTable` | Order #, customer, status, outstanding/total, actions | order, customer, status, outstanding, actions | total | paid, created |
| `OrderLinesTable` | Description, type/count, status, line total, actions | description, count, status, line total, actions | line type | unit price, line discount, tax |
| `FulfillmentTable` | Order #, customer, task/line, status, team, actions | order, task/line, status, actions | customer | assigned team, updated |
| `CustomersTable` | Name, main contact, primary address, counts, actions | name, main contact, actions | primary address | contact count, address count, added |
| `ServicesTable` | Name, SKU, price, duration, active switch, actions | name, price, active, actions | SKU | duration, recipe count |
| `ItemsTable` | Name, SKU, unit, price, on-hand/low, active switch, actions | name, unit, price, on-hand, active, actions | SKU | reorder level |
| `DiscountsTable` | Code/name, value, scope, validity, active switch, actions | code, value, scope, active, actions | name | validity, usage |
| `EmployeesTable` | Name, role, phone, assigned orders, active switch, actions | name, role, active, actions | phone | assigned orders |
| `StockTable` | Item/SKU, on hand, available, low/OK, actions | item, on-hand, available, state, actions | reserved | reorder level |
| `MovementsTable` | Item, type, quantity, when, order link | when, item, type, quantity | order | note, override |
| `PaymentLedgerTable` | Order #, customer, amount/refunded, status, paid at, order link | paid at, order, amount, status | customer | method, refunded, reference, refund count |

Notes:

- `OrderLinesTable` may keep `autoHeight` rather than a fixed grid height.
- For tables with active switches, render a compact `Switch` in the card header and keep edit/archive in the action menu.
- Make card primary titles `noWrap` with `minWidth: 0` and expose the full value via `title` when needed.

### 5. Headers, toolbars, tabs

1. **`PageHeader.tsx`:**
   - Responsive title size (`1.75rem` on `xs`, `2.125rem` on `sm+`).
   - Stack title/actions on `xs`; actions remain wrapped and touch-friendly.
   - Keep subtitle readable; avoid forcing a fixed width.
2. **`OrderDetailPage.tsx` header:**
   - On phones, show `OrderStatusChip` + a `MoreVert` menu containing `Fulfillment`, `Manage team`, and `Back to orders`; on `sm+` keep the current visible buttons.
   - Make the status action row (`Place`, `Confirm`, `Fulfill`, `Cancel`, `Draft settings`) stack full-width on `xs`.
   - Make `Add line` easy to hit on touch.
3. **Toolbars** (`OrdersToolbar`, `FulfillmentToolbar`, `MovementsToolbar`, `CatalogToolbar`, `DiscountsToolbar`, `CustomersToolbar`, `EmployeesToolbar`):
   - Introduce a shared `ToolbarStack` (or update each) with `direction={{ xs: "column", sm: "row" }}` instead of `md`.
   - Search fields full-width on `xs`; filters full-width or two-per-row; primary action full-width on `xs`.
   - Ensure 44px touch height on mobile.
4. **Tabs** (`CatalogPage`, `InventoryPage`):
   - `variant="fullWidth"` on `xs`, normal on `sm+`.
   - Ensure tab minimum height 44–48px.
5. **Dashboard:**
   - Make chart height responsive (≈220px on phones, 320px on `sm+`) and reduce margins/axis label on phones.
   - Add a small color legend for “Orders” and “Payments”.
   - Make the period `ToggleButtonGroup` full-width/wrapping on phones.
   - Let the recent-order right-hand status/amount/due stack wrap.
   - Keep quick links wrapping.
6. **`RecipesPanel`:** stack item name and quantity on `xs`; keep row layout on `sm+`.

### 6. Dialogs and forms

1. **`FormDialog.tsx`:**
   - Add `fullScreenOnMobile` (default: `maxWidth !== "xs"`).
   - On phones, set `fullScreen`; use sticky title/actions through the normal full-screen Dialog layout.
   - On `xs`, stack `DialogActions` buttons full-width; on `sm+` keep the row.
   - Add bottom safe-area padding to full-screen dialogs.
2. **`OrderHistoryDialog.tsx`:** make it full-screen on phones like other long dialogs.
3. **Mobile input improvements:**
   - Add `inputMode="decimal"` to money/quantity/tax fields.
   - Add `inputMode="numeric"` to count/usage-limit/estimated-minutes fields.
   - Add `type="tel"` + `autoComplete="tel"` to phone/contact fields.
   - Add `fullWidth` to `Autocomplete` components (`NewOrderDialog`, `AssignEmployeesDialog`).
4. **`CustomerDialog.tsx`:**
   - Contact row: stack the text field and icon buttons on `xs`.
   - Address header row: allow wrap/stack on `xs`.
   - Keep the primary/main radio behavior unchanged.
5. **`DiscountDialog.tsx`:**
   - Keep multi-select target pickers; make `renderValue` compact (e.g. “3 services selected”) on narrow widths to avoid overflow.
6. Keep `ConfirmDialog`, `PaymentDialog`, `RefundDialog`, `StockActionDialog`, `OrderSettingsDialog`, and `ApplyDiscountDialog` centered on phones (`maxWidth="xs"`).

### 7. Page-level spacing and overflow

- Change page-level `Stack spacing={3}` to `spacing={{ xs: 2, sm: 3 }}` in all laundry page components.
- Use `minWidth: 0` on flex children that contain text or tables.
- Add `overflowX: "hidden"` to the main column and verify no page-level horizontal scroll.
- Replace `100vh` with `100dvh` in the shell and drawer paper.

## Validation

Run:

- `bun run typecheck`
- `bun run lint`
- `bun run build`

Manual viewport matrix (Chrome DevTools device emulation):

- `360×640`, `390×844`, `768×1024`, `1024×768`, `1280×800`, `1440×900`.

Routes:

- `/modules/laundry`
- `/modules/laundry/orders`
- `/modules/laundry/orders/[id]`
- `/modules/laundry/fulfillment`
- `/modules/laundry/customers`
- `/modules/laundry/catalog`
- `/modules/laundry/inventory`
- `/modules/laundry/discounts`
- `/modules/laundry/employees`
- `/modules/laundry/payments`

Checks:

- No horizontal page scroll; tables either fit or use the intended card list.
- Every action is reachable; no action column is permanently off-screen on tablet.
- Drawer opens/closes; closes after navigation; sidebar desktop state still persists.
- Full-screen phone dialogs scroll correctly with the on-screen keyboard; primary action remains reachable.
- Chart is readable at 360px and does not clip labels.
- Long order numbers, customer names, item names, and discount codes truncate cleanly.
- Active switches and card action menus are usable at 44px touch size.
- Safe-area insets do not overlap the AppBar, drawer footer, snackbar, or dialog actions.
- Keyboard focus order and `aria-label`s remain valid on tablet with a hardware keyboard.

## Risks / implementation notes

- `ResponsiveDataTable` must gate breakpoint-dependent layout behind `mounted` to avoid hydration flashes.
- The community `DataGrid` does not expose `listView`/`listViewColumn` publicly (they are forced/internal in this version); use the custom card list, not DataGrid list view.
- Column pinning is not available in the community DataGrid; fit tablet columns by hiding lower-priority columns.
- If a tablet column set still overflows at 768px, hide the next lowest-priority column and re-check; do not reintroduce fixed widths or horizontal page scrolling.
- Keep the existing loading skeleton/`CircularProgress` patterns; the new skeleton is only for resolving the breakpoint.

## Out of scope

- No data model, seed, service, or Dexie changes.
- No new routes or features.
- No bottom navigation bar (rejected in favor of the AppBar + drawer).
- No changes to other modules or the global theme.
