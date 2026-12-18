import type { PermissionKey, Role } from "../../db/types";

export const ALL_PERMISSIONS: { key: PermissionKey; label: string; group: string }[] = [
  { key: "dashboard.view", label: "View dashboard", group: "Overview" },
  { key: "orders.view", label: "View orders", group: "Orders" },
  { key: "orders.manage", label: "Create / edit orders", group: "Orders" },
  { key: "orders.cancel", label: "Cancel orders", group: "Orders" },
  { key: "orders.reopen", label: "Reopen orders", group: "Orders" },
  { key: "fulfillment.view", label: "View fulfillment", group: "Fulfillment" },
  { key: "fulfillment.manage", label: "Update lines & assignments", group: "Fulfillment" },
  { key: "customers.view", label: "View customers", group: "Customers" },
  { key: "customers.manage", label: "Manage customers", group: "Customers" },
  { key: "catalog.view", label: "View catalog", group: "Catalog" },
  { key: "catalog.manage", label: "Manage catalog", group: "Catalog" },
  { key: "inventory.view", label: "View inventory", group: "Inventory" },
  { key: "inventory.manage", label: "Adjust / wastage", group: "Inventory" },
  { key: "inventory.count", label: "Cycle counts", group: "Inventory" },
  { key: "inventory.purchase", label: "Purchasing & suppliers", group: "Inventory" },
  { key: "discounts.view", label: "View discounts", group: "Pricing" },
  { key: "discounts.manage", label: "Manage discounts", group: "Pricing" },
  { key: "payments.view", label: "View payments", group: "Payments" },
  { key: "payments.collect", label: "Collect payments", group: "Payments" },
  { key: "payments.void", label: "Void payments", group: "Payments" },
  { key: "payments.refund.request", label: "Request refunds", group: "Payments" },
  { key: "payments.refund.approve", label: "Approve refunds", group: "Payments" },
  { key: "finance.view", label: "View finance", group: "Finance" },
  { key: "finance.expenses", label: "Manage expenses", group: "Finance" },
  { key: "finance.drawer", label: "Cash drawer", group: "Finance" },
  { key: "employees.view", label: "View employees", group: "Employees" },
  { key: "employees.manage", label: "Manage employees", group: "Employees" },
  { key: "machines.view", label: "View machines", group: "Machines" },
  { key: "machines.manage", label: "Manage machines", group: "Machines" },
  { key: "loyalty.view", label: "View loyalty & packages", group: "Loyalty" },
  { key: "loyalty.manage", label: "Manage loyalty & packages", group: "Loyalty" },
  { key: "reports.view", label: "View reports", group: "Reports" },
  { key: "reports.export", label: "Export CSV", group: "Reports" },
  { key: "settings.view", label: "View settings", group: "Admin" },
  { key: "settings.manage", label: "Manage settings", group: "Admin" },
  { key: "users.view", label: "View users & roles", group: "Admin" },
  { key: "users.manage", label: "Manage users & roles", group: "Admin" },
  { key: "audit.view", label: "View activity log", group: "Admin" },
  { key: "trash.view", label: "View trash", group: "Admin" },
  { key: "trash.manage", label: "Restore / purge records", group: "Admin" },
];

export const ALL_PERMISSION_KEYS: PermissionKey[] = ALL_PERMISSIONS.map((item) => item.key);

export const ROLE_PRESETS: Record<string, PermissionKey[]> = {
  Manager: ALL_PERMISSION_KEYS.filter(
    (key) => key !== "settings.manage" && key !== "users.manage" && key !== "trash.manage",
  ),
  Cashier: [
    "dashboard.view",
    "orders.view",
    "orders.manage",
    "fulfillment.view",
    "fulfillment.manage",
    "customers.view",
    "customers.manage",
    "catalog.view",
    "discounts.view",
    "payments.view",
    "payments.collect",
    "payments.refund.request",
    "loyalty.view",
    "loyalty.manage",
    "reports.view",
  ],
  Technician: [
    "dashboard.view",
    "orders.view",
    "fulfillment.view",
    "fulfillment.manage",
    "inventory.view",
    "inventory.manage",
    "machines.view",
    "machines.manage",
  ],
};

export function hasPermission(role: Role | null | undefined, permission: PermissionKey): boolean {
  if (!role || role.deletedAt !== null) return false;
  if (role.isSuperAdmin) return true;
  return role.permissions.includes(permission);
}
