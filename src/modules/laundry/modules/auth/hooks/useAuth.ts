import { useLiveQuery } from "dexie-react-hooks";
import { laundryDb } from "../../../db/database";
import type { PermissionKey } from "../../../db/types";
import { useAuthStore } from "../../../stores/authStore";
import { actorFrom, SYSTEM_ACTOR, type AuthUserBundle } from "../types";
import { hasPermission } from "../permissions";

export function useAuth(): AuthUserBundle | null | undefined {
  const currentUserId = useAuthStore((state) => state.currentUserId);
  return useLiveQuery(async () => {
    const uid = currentUserId ?? (await resolveSuper());
    if (!uid) return null;
    const user = await laundryDb.users.get(uid);
    if (!user || user.deletedAt !== null || !user.isActive) {
      const fallback = await resolveSuper();
      if (!fallback || fallback === uid) return null;
      const fallbackUser = await laundryDb.users.get(fallback);
      if (!fallbackUser) return null;
      const role = await laundryDb.roles.get(fallbackUser.roleId);
      return { user: fallbackUser, role: role ?? null, actor: actorFrom(fallbackUser, role ?? null) };
    }
    const role = await laundryDb.roles.get(user.roleId);
    return { user, role: role ?? null, actor: actorFrom(user, role ?? null) };
  }, [currentUserId]);
}

async function resolveSuper(): Promise<string | null> {
  const roles = await laundryDb.roles.toArray();
  const superRole = roles.find((role) => role.isSuperAdmin && role.deletedAt === null);
  if (!superRole) return null;
  const users = await laundryDb.users.toArray();
  const user =
    users.find(
      (candidate) =>
        candidate.deletedAt === null &&
        candidate.isActive &&
        candidate.roleId === superRole.id &&
        candidate.usernameKey === "SUPERADMIN",
    ) ??
    users.find(
      (candidate) =>
        candidate.deletedAt === null && candidate.isActive && candidate.roleId === superRole.id,
    );
  return user?.id ?? null;
}

export function useActor() {
  const auth = useAuth();
  return auth?.actor ?? SYSTEM_ACTOR;
}

export function usePermission(permission: PermissionKey): boolean {
  const auth = useAuth();
  return auth ? hasPermission(auth.role, permission) : false;
}

export function usePermissions(): (permission: PermissionKey) => boolean {
  const auth = useAuth();
  return (permission) => (auth ? hasPermission(auth.role, permission) : false);
}
