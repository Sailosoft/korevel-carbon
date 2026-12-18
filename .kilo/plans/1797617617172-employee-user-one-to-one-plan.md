# Employee ↔ User optional one-to-one link

## Goal

Make the laundry module's Employee ↔ User relationship an enforced optional one-to-one:

- Each employee links to **at most one** non-deleted user (zero allowed: technicians who never log in).
- Each user links to **at most one** employee (zero allowed: admin accounts that are not operational employees).
- Keep `User.employeeId` as the single foreign key; do **not** add `userId` to `Employee`.

## Current state (evidence)

- `src/modules/laundry/db/types.ts:478-489` — `User.employeeId: string | null`; `Employee` (`db/types.ts:89-98`) has no user field. The FK direction is already correct.
- `src/modules/laundry/db/schema.ts:63` — `users` index is `id, &usernameKey, roleId, isActive, deletedAt`; no `employeeId` index, no uniqueness.
- `src/modules/laundry/modules/auth/services/authService.ts:35-107` — `saveUser` does not validate the selected employee or check duplicate links, and writes outside a transaction.
- `src/modules/laundry/modules/employees/services/employeeService.ts:54-96` — `archiveEmployee` ignores linked users.
- `src/modules/laundry/modules/auth/types.ts:3-27` — `ActorSnapshot` does not expose `employeeId`.
- `src/modules/laundry/modules/auth/components/UsersPage.tsx:313-321` — employee dropdown lists every employee regardless of existing links.
- `src/modules/laundry/modules/employees/components/EmployeesTable.tsx` / `EmployeesPage.tsx` — no linked-user display from the employee side.

## Decisions

- **Cardinality:** optional one-to-one. Enforce uniqueness in the service layer among users with `deletedAt === null` (including inactive users). Archived users do not block re-linking.
- **Editing:** link is edited only from **Users & Roles**. Employees page/dialog displays the linked account read-only and links to `/modules/laundry/users`. No dual-write UI.
- **Archive employee:** automatically unlink and deactivate linked non-deleted user(s) — set `employeeId: null`, `isActive: false`, keep `deletedAt: null` so an admin can edit/reactivate. Confirm dialog warns before archiving.
- **Guards:** archiving an employee is blocked if the linked user is the current actor, or is the last active SystemAdmin.
- **Inactive employee link:** allowed if the employee exists and is not deleted (the link is identity, not assignment).

## Tasks

1. **Schema v5 + migration**
   - `src/modules/laundry/db/schema.ts`: rename current `SCHEMA` to `SCHEMA_V4`; set `SCHEMA_VERSION = 5`; define new `SCHEMA` as `{ ...SCHEMA_V4, users: "id, &usernameKey, roleId, employeeId, isActive, deletedAt" }`.
   - `src/modules/laundry/db/database.ts`: import `SCHEMA_V4`; register `this.version(4).stores(SCHEMA_V4).upgrade(migrateV3ToV4);` then `this.version(SCHEMA_VERSION).stores(SCHEMA).upgrade(migrateV4ToV5);`.
   - Add `migrateV4ToV5(tx)`: read users; group non-deleted rows with non-null `employeeId` by employee; keep one per employee (prefer `isActive`, then latest `updatedAt`, then id) and set `employeeId: null` on the rest.

2. **Actor snapshot**
   - `src/modules/laundry/modules/auth/types.ts`: add `employeeId: string | null` to `ActorSnapshot`; set `null` in `SYSTEM_ACTOR`; populate from `user.employeeId ?? null` in `actorFrom`.

3. **Enforce link rules in `saveUser`**
   - `src/modules/laundry/modules/auth/services/authService.ts`:
     - Wrap existing checks and writes in `laundryDb.transaction("rw", laundryDb.users, laundryDb.roles, laundryDb.employees, async () => …)`.
     - When `input.employeeId` is non-null: load employee; throw `Select a valid employee.` if missing or `deletedAt !== null`.
     - Query users by `employeeId`; if another user with `deletedAt === null` has the same link, throw `Employee <name> is already linked to @<username>.`
     - Preserve existing username uniqueness and super-admin guards.

4. **Archive employee auto-unlink/deactivate**
   - `src/modules/laundry/modules/employees/services/employeeService.ts` (`archiveEmployee`):
     - Capture `actor` from `assertPermission("employees.manage")`.
     - Add `laundryDb.users` and `laundryDb.roles` to the existing transaction.
     - Find linked users: `where("employeeId").equals(id)` filtered by `deletedAt === null`.
     - If a linked user is `actor.id`, throw `You cannot archive the employee linked to the account you are using.`
     - If a linked user has an `isSuperAdmin` role and no other active super-admin exists, throw `Cannot archive: @<username> is the last active SystemAdmin.`
     - Archive employee and delete order/line assignments as today.
     - Update each linked user to `{ employeeId: null, isActive: false, updatedAt: now }` (leave `deletedAt` as-is).
     - After the transaction, call `recordActivity` for each unlinked user (`module: "Users"`, `entityType: "user"`, `action: "Updated"`, summary includes employee name) and keep the existing `recordOrderEvent` loop.

5. **Users page dropdown filtering**
   - `src/modules/laundry/modules/auth/components/UsersPage.tsx`:
     - Build a `Set` of `employeeId`s linked to other non-deleted users (exclude the user currently being edited).
     - Employee menu options: non-deleted active employees plus the form's currently linked employee if inactive; omit employees already linked to another user. Label inactive current link as `(inactive)`.
     - Keep the `None` option; errors already surface through `FormDialog`.

6. **Employees page/dialog display + archive warning**
   - `src/modules/laundry/modules/employees/hooks/useEmployees.ts`: add a live-query hook returning `Map<employeeId, User>` for non-deleted users with a non-null `employeeId`.
   - `src/modules/laundry/modules/employees/components/EmployeesPage.tsx`: use the hook; pass linked user per row to `EmployeesTable` and `linkedUser` for `deleting`.
   - `EmployeesTable.tsx`: add a `Login` column showing `@username` or `—` (hidden on small screens via `COLUMN_VISIBILITY`), and add it to the mobile card meta.
   - `EmployeeDialog.tsx`: show `Linked login: @username (Display Name)` or `No login linked`, with a link/button to `/modules/laundry/users`.
   - `DeleteEmployeeDialog.tsx`: accept `linkedUser?: User | null`; when present, description warns that the employee will be archived and `@username` will be unlinked and deactivated; adjust the success notification.

7. **Validation**
   - Run `bun run typecheck`, `bun run lint`, and `bun run build` (no test suite exists in the repo).
   - Manual checks:
     - Existing v4 DB upgrades to v5; duplicate employee links are deduped; `users.employeeId` index exists.
     - Linking a second user to the same employee is hidden in the dropdown and rejected by `saveUser`.
     - Editing a linked user's other fields without changing the employee still saves.
     - Employee table/dialog shows linked `@username`; unlinked employees show `—`.
     - Archiving a linked employee unlinks and deactivates the user (visible as Inactive on Users page), with the confirm dialog warning first.
     - Archiving is blocked when the linked user is the current actor or the last active SystemAdmin.
     - Archiving an unlinked employee and toggling employee `isActive` behave as before.
     - `Login As` picker excludes a deactivated linked user; reactivating the user requires re-linking an employee.

## Risks / notes

- IndexedDB v5 upgrade runs over all users; the dedupe step must ignore null `employeeId` and archived rows.
- Because auth is simulated (Login As), deactivating a linked user removes them from the Login As picker until reactivated.
- Seeded/baseline users start with `employeeId: null`; admins link them from Users & Roles. No baseline auto-linking.
