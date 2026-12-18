import { laundryDb } from "../../../db/database";
import type { PermissionKey, Role, User } from "../../../db/types";
import { ID_PREFIX, newId } from "../../../lib/ids";
import { normalizeCode, requiredText } from "../../../lib/validation";
import { recordActivity } from "../../audit/services/activityService";
import { assertPermission, findSuperAdminBundle } from "./actor";
import { actorFrom, type AuthUserBundle } from "../types";

export { resolveActor, assertPermission } from "./actor";

export async function getActiveUserBundles(): Promise<AuthUserBundle[]> {
  const [users, roles] = await Promise.all([
    laundryDb.users.toArray(),
    laundryDb.roles.toArray(),
  ]);
  const rolesById = new Map(roles.map((role) => [role.id, role]));
  return users
    .filter((user) => user.deletedAt === null && user.isActive)
    .sort((a, b) => a.displayName.localeCompare(b.displayName))
    .map((user) => {
      const role = rolesById.get(user.roleId) ?? null;
      return { user, role, actor: actorFrom(user, role) };
    });
}

export type UserInput = {
  id?: string;
  username: string;
  displayName: string;
  roleId: string;
  employeeId: string | null;
  isActive: boolean;
};

export async function saveUser(input: UserInput): Promise<User> {
  await assertPermission("users.manage");
  const username = requiredText(input.username, "Username");
  const usernameKey = normalizeCode(username);
  const displayName = requiredText(input.displayName, "Display name");

  return laundryDb.transaction(
    "rw",
    laundryDb.users,
    laundryDb.roles,
    laundryDb.employees,
    laundryDb.activityLog,
    async () => {
      const role = await laundryDb.roles.get(input.roleId);
      if (!role || role.deletedAt !== null) throw new Error("Select a valid role.");

      const existingUsers = await laundryDb.users.toArray();
      const owner = existingUsers.find(
        (user) => user.usernameKey === usernameKey && user.id !== input.id,
      );
      if (owner) throw new Error(`Username ${username} is already taken.`);

      if (input.employeeId !== null) {
        const employee = await laundryDb.employees.get(input.employeeId);
        if (!employee || employee.deletedAt !== null) {
          throw new Error("Select a valid employee.");
        }
        const linked = existingUsers.find(
          (user) =>
            user.id !== input.id &&
            user.deletedAt === null &&
            user.employeeId === employee.id,
        );
        if (linked) {
          throw new Error(
            `Employee ${employee.name} is already linked to @${linked.username}.`,
          );
        }
      }

      const now = new Date().toISOString();
      if (input.id) {
        const existing = await laundryDb.users.get(input.id);
        if (!existing || existing.deletedAt !== null) {
          throw new Error("This user no longer exists.");
        }
        const next: User = {
          ...existing,
          username,
          usernameKey,
          displayName,
          roleId: role.id,
          employeeId: input.employeeId,
          isActive: input.isActive,
          updatedAt: now,
        };
        if (!next.isActive && existing.isActive && role.isSuperAdmin) {
          const activeSupers = existingUsers.filter(
            (user) =>
              user.id !== existing.id &&
              user.deletedAt === null &&
              user.isActive &&
              user.roleId === role.id,
          );
          if (activeSupers.length === 0) {
            throw new Error("At least one active SystemAdmin user must remain.");
          }
        }
        await laundryDb.users.put(next);
        await recordActivity({
          module: "Users",
          entityType: "user",
          entityId: next.id,
          action: "Updated",
          summary: `User ${next.username} updated.`,
        });
        return next;
      }

      const created: User = {
        id: newId(ID_PREFIX.user),
        username,
        usernameKey,
        displayName,
        roleId: role.id,
        employeeId: input.employeeId,
        isActive: input.isActive,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      await laundryDb.users.add(created);
      await recordActivity({
        module: "Users",
        entityType: "user",
        entityId: created.id,
        action: "Created",
        summary: `User ${created.username} created.`,
      });
      return created;
    },
  );
}

export async function archiveUser(id: string): Promise<void> {
  const actor = await assertPermission("users.manage");
  const user = await laundryDb.users.get(id);
  if (!user || user.deletedAt !== null) throw new Error("This user no longer exists.");
  if (actor.id === user.id) throw new Error("You cannot archive the account you are using.");
  const role = await laundryDb.roles.get(user.roleId);
  if (role?.isSuperAdmin) {
    const supers = (await laundryDb.users.toArray()).filter(
      (candidate) =>
        candidate.id !== user.id &&
        candidate.deletedAt === null &&
        candidate.isActive &&
        candidate.roleId === role.id,
    );
    if (supers.length === 0) throw new Error("At least one active SystemAdmin user must remain.");
  }
  const now = new Date().toISOString();
  await laundryDb.users.put({
    ...user,
    usernameKey: `DELETED-${user.id}-${user.usernameKey}`,
    isActive: false,
    deletedAt: now,
    updatedAt: now,
  });
  await recordActivity({
    module: "Users",
    entityType: "user",
    entityId: id,
    action: "Archived",
    summary: `User ${user.username} archived.`,
  });
}

export type RoleInput = {
  id?: string;
  name: string;
  description: string;
  permissions: PermissionKey[];
};

export async function saveRole(input: RoleInput): Promise<Role> {
  await assertPermission("users.manage");
  const name = requiredText(input.name, "Role name");
  const nameKey = normalizeCode(name);
  const existingRoles = await laundryDb.roles.toArray();
  if (existingRoles.some((role) => role.nameKey === nameKey && role.id !== input.id)) {
    throw new Error(`Role ${name} already exists.`);
  }
  const now = new Date().toISOString();
  if (input.id) {
    const existing = await laundryDb.roles.get(input.id);
    if (!existing || existing.deletedAt !== null) throw new Error("This role no longer exists.");
    if (existing.isSuperAdmin) throw new Error("The SystemAdmin role cannot be modified.");
    const next: Role = {
      ...existing,
      name,
      nameKey,
      description: input.description.trim(),
      permissions: Array.from(new Set(input.permissions)),
      updatedAt: now,
    };
    await laundryDb.roles.put(next);
    await recordActivity({
      module: "Users",
      entityType: "role",
      entityId: next.id,
      action: "Updated",
      summary: `Role ${next.name} updated.`,
    });
    return next;
  }
  const created: Role = {
    id: newId(ID_PREFIX.role),
    name,
    nameKey,
    description: input.description.trim(),
    permissions: Array.from(new Set(input.permissions)),
    isSuperAdmin: false,
    isSystem: false,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  await laundryDb.roles.add(created);
  await recordActivity({
    module: "Users",
    entityType: "role",
    entityId: created.id,
    action: "Created",
    summary: `Role ${created.name} created.`,
  });
  return created;
}

export async function archiveRole(id: string): Promise<void> {
  await assertPermission("users.manage");
  const role = await laundryDb.roles.get(id);
  if (!role || role.deletedAt !== null) throw new Error("This role no longer exists.");
  if (role.isSystem || role.isSuperAdmin) throw new Error("System roles cannot be archived.");
  const activeUsers = (await laundryDb.users.toArray()).filter(
    (user) => user.roleId === id && user.deletedAt === null && user.isActive,
  );
  if (activeUsers.length > 0) {
    throw new Error("Reassign active users before archiving this role.");
  }
  const now = new Date().toISOString();
  await laundryDb.roles.put({
    ...role,
    nameKey: `DELETED-${role.id}-${role.nameKey}`,
    deletedAt: now,
    updatedAt: now,
  });
  await recordActivity({
    module: "Users",
    entityType: "role",
    entityId: id,
    action: "Archived",
    summary: `Role ${role.name} archived.`,
  });
}

export async function resolveDefaultActorId(): Promise<string | null> {
  const bundle = await findSuperAdminBundle();
  return bundle?.user.id ?? null;
}
