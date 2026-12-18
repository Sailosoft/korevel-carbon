import { laundryDb } from "../../../db/database";
import type { PermissionKey, Role, User } from "../../../db/types";
import { useAuthStore } from "../../../stores/authStore";
import { hasPermission } from "../permissions";
import { actorFrom, SYSTEM_ACTOR, type ActorSnapshot } from "../types";

export async function findSuperAdminBundle(): Promise<{ user: User; role: Role } | null> {
  const roles = await laundryDb.roles.toArray();
  const superRole = roles.find((role) => role.isSuperAdmin && role.deletedAt === null);
  if (!superRole) return null;
  const users = await laundryDb.users.toArray();
  const superUser =
    users.find(
      (user) =>
        user.deletedAt === null &&
        user.isActive &&
        user.roleId === superRole.id &&
        user.usernameKey === "SUPERADMIN",
    ) ??
    users.find(
      (user) => user.deletedAt === null && user.isActive && user.roleId === superRole.id,
    );
  if (!superUser) return null;
  return { user: superUser, role: superRole };
}

export async function resolveActor(): Promise<ActorSnapshot> {
  const currentUserId = useAuthStore.getState().currentUserId;
  if (currentUserId) {
    const user = await laundryDb.users.get(currentUserId);
    if (user && user.deletedAt === null && user.isActive) {
      const role = await laundryDb.roles.get(user.roleId);
      return actorFrom(user, role ?? null);
    }
  }
  const fallback = await findSuperAdminBundle();
  if (fallback) return actorFrom(fallback.user, fallback.role);
  return SYSTEM_ACTOR;
}

export async function assertPermission(permission: PermissionKey): Promise<ActorSnapshot> {
  const actor = await resolveActor();
  const allowed =
    actor.isSuperAdmin ||
    (actor.roleId !== null &&
      actor.permissions.includes(permission));
  if (!allowed) {
    throw new Error(`Your role (${actor.roleName}) is not allowed to ${permission}.`);
  }
  return actor;
}

export function actorCan(actor: ActorSnapshot | null | undefined, permission: PermissionKey): boolean {
  if (!actor) return false;
  if (actor.isSuperAdmin) return true;
  return actor.permissions.includes(permission);
}

export function roleAllows(role: Role | null | undefined, permission: PermissionKey): boolean {
  return hasPermission(role, permission);
}
