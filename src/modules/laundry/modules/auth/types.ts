import type { PermissionKey, Role, User } from "../../db/types";

export type ActorSnapshot = {
  id: string | null;
  name: string;
  username: string;
  roleId: string | null;
  roleName: string;
  isSuperAdmin: boolean;
  permissions: PermissionKey[];
};

export type AuthUserBundle = {
  user: User;
  role: Role | null;
  actor: ActorSnapshot;
};

export const SYSTEM_ACTOR: ActorSnapshot = {
  id: null,
  name: "System",
  username: "system",
  roleId: null,
  roleName: "System",
  isSuperAdmin: true,
  permissions: [],
};

export function actorFrom(user: User, role: Role | null): ActorSnapshot {
  return {
    id: user.id,
    name: user.displayName || user.username,
    username: user.username,
    roleId: role?.id ?? null,
    roleName: role?.name ?? "No role",
    isSuperAdmin: role?.isSuperAdmin ?? false,
    permissions: role?.permissions ?? [],
  };
}
