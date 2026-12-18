import { laundryDb } from "./database";
import type {
  Category,
  Machine,
  PrepaidPackage,
  Role,
  Supplier,
  User,
} from "./types";
import { newId, ID_PREFIX } from "../lib/ids";
import { ALL_PERMISSION_KEYS, ROLE_PRESETS } from "../modules/auth/permissions";
import { defaultSettings } from "../modules/settings/types";

async function ensureSettings(): Promise<void> {
  const existing = await laundryDb.settings.get("default");
  if (!existing) await laundryDb.settings.put(defaultSettings());
}

async function ensureRolesAndUsers(): Promise<void> {
  const now = new Date().toISOString();
  const roles = await laundryDb.roles.toArray();
  const roleByName = new Map(roles.map((role) => [role.nameKey, role]));

  async function ensureRole(
    name: string,
    description: string,
    permissions: Role["permissions"],
    options: { isSuperAdmin?: boolean; isSystem?: boolean } = {},
  ): Promise<Role> {
    const nameKey = name.toUpperCase();
    const existing = roleByName.get(nameKey);
    if (existing) return existing;
    const role: Role = {
      id: newId(ID_PREFIX.role),
      name,
      nameKey,
      description,
      permissions,
      isSuperAdmin: options.isSuperAdmin ?? false,
      isSystem: options.isSystem ?? false,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    await laundryDb.roles.add(role);
    roleByName.set(nameKey, role);
    return role;
  }

  const systemAdmin = await ensureRole("SystemAdmin", "Full access (bypasses all permissions)", ALL_PERMISSION_KEYS, {
    isSuperAdmin: true,
    isSystem: true,
  });
  await ensureRole("Manager", "Operations manager", ROLE_PRESETS.Manager);
  await ensureRole("Cashier", "Front counter cashier", ROLE_PRESETS.Cashier);
  await ensureRole("Technician", "Laundry technician", ROLE_PRESETS.Technician);

  const users = await laundryDb.users.toArray();
  const usernames = new Set(users.map((user) => user.usernameKey));

  async function ensureUser(
    username: string,
    displayName: string,
    role: Role,
  ): Promise<void> {
    const usernameKey = username.toUpperCase();
    if (usernames.has(usernameKey)) return;
    const user: User = {
      id: newId(ID_PREFIX.user),
      username,
      usernameKey,
      displayName,
      roleId: role.id,
      employeeId: null,
      isActive: true,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    await laundryDb.users.add(user);
    usernames.add(usernameKey);
  }

  await ensureUser("superadmin", "Super Admin", systemAdmin);
  const managerRole = roleByName.get("MANAGER");
  const cashierRole = roleByName.get("CASHIER");
  const techRole = roleByName.get("TECHNICIAN");
  if (managerRole) await ensureUser("manager", "Store Manager", managerRole);
  if (cashierRole) await ensureUser("cashier", "Counter Cashier", cashierRole);
  if (techRole) await ensureUser("technician", "Laundry Technician", techRole);
}

async function ensureCatalogExtras(): Promise<void> {
  const now = new Date().toISOString();
  if ((await laundryDb.categories.count()) === 0) {
    const categories: Category[] = [
      ["Wash & Fold", "Service"],
      ["Dry Cleaning", "Service"],
      ["Pressing", "Service"],
      ["Detergents", "Item"],
      ["Packaging", "Item"],
    ].map(([name, kind], index) => ({
      id: newId(ID_PREFIX.category),
      name,
      nameKey: name.toUpperCase(),
      kind: kind as Category["kind"],
      description: "",
      sortOrder: index,
      isActive: true,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    }));
    await laundryDb.categories.bulkPut(categories);
  }

  if ((await laundryDb.suppliers.count()) === 0) {
    const suppliers: Supplier[] = [
      {
        id: newId(ID_PREFIX.supplier),
        name: "CleanChem Supplies",
        nameKey: "CLEANCHEM SUPPLIES",
        contactPerson: "Ana Cruz",
        phone: "0917-555-0101",
        email: "sales@cleanchem.example",
        address: "Manila",
        notes: "",
        isActive: true,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      },
      {
        id: newId(ID_PREFIX.supplier),
        name: "PackRight Trading",
        nameKey: "PACKRIGHT TRADING",
        contactPerson: "Ben Lim",
        phone: "0917-555-0102",
        email: "orders@packright.example",
        address: "Quezon City",
        notes: "",
        isActive: true,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      },
    ];
    await laundryDb.suppliers.bulkPut(suppliers);
  }

  if ((await laundryDb.machines.count()) === 0) {
    const machines: Machine[] = [
      {
        id: newId(ID_PREFIX.machine),
        name: "Washer 1",
        code: "WSH-01",
        codeKey: "WSH-01",
        type: "Washer",
        capacityLabel: "10 kg",
        status: "Available",
        lastMaintenanceAt: null,
        nextMaintenanceAt: null,
        notes: "",
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      },
      {
        id: newId(ID_PREFIX.machine),
        name: "Dryer 1",
        code: "DRY-01",
        codeKey: "DRY-01",
        type: "Dryer",
        capacityLabel: "12 kg",
        status: "Available",
        lastMaintenanceAt: null,
        nextMaintenanceAt: null,
        notes: "",
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      },
    ];
    await laundryDb.machines.bulkPut(machines);
  }

  if ((await laundryDb.prepaidPackages.count()) === 0) {
    const packages: PrepaidPackage[] = [
      {
        id: newId(ID_PREFIX.package),
        name: "5-Wash Bundle",
        nameKey: "5-WASH BUNDLE",
        description: "Prepaid credit with a bonus for regular customers.",
        priceMinor: 100000,
        creditMinor: 110000,
        bonusMinor: 10000,
        validityDays: 180,
        isActive: true,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      },
    ];
    await laundryDb.prepaidPackages.bulkPut(packages);
  }
}

async function backfillRuntimeDefaults(): Promise<void> {
  const orders = await laundryDb.orders.toArray();
  for (const order of orders) {
    const patch: Partial<typeof order> = {};
    let changed = false;
    if (!order.trackingToken) {
      patch.trackingToken = `trk_${crypto.randomUUID().replace(/-/g, "")}`;
      changed = true;
    }
    if (order.dueAt === undefined) {
      patch.dueAt = null;
      changed = true;
    }
    if (order.sourceOrderId === undefined) {
      patch.sourceOrderId = null;
      changed = true;
    }
    if (order.loyaltyAwardedAt === undefined) {
      patch.loyaltyAwardedAt = null;
      changed = true;
    }
    if (!order.suppressedAutoDiscountIds) {
      patch.suppressedAutoDiscountIds = [];
      changed = true;
    }
    if (changed) await laundryDb.orders.put({ ...order, ...patch });
  }

  const customers = await laundryDb.customers.toArray();
  for (const customer of customers) {
    if (customer.loyaltyPoints === undefined || customer.creditBalance === undefined) {
      await laundryDb.customers.put({
        ...customer,
        email: customer.email ?? null,
        notes: customer.notes ?? null,
        loyaltyPoints: customer.loyaltyPoints ?? 0,
        creditBalance: customer.creditBalance ?? 0,
      });
    }
  }
}

export async function ensureBaseline(): Promise<void> {
  await ensureSettings();
  await ensureRolesAndUsers();
  await ensureCatalogExtras();
  await backfillRuntimeDefaults();
}
