"use client";

import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import AddIcon from "@mui/icons-material/Add";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import FormControl from "@mui/material/FormControl";
import FormControlLabel from "@mui/material/FormControlLabel";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import Tab from "@mui/material/Tab";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tabs from "@mui/material/Tabs";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { laundryDb } from "../../../db/database";
import type { PermissionKey, Role, User } from "../../../db/types";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { FormDialog } from "../../../shared/components/FormDialog";
import { PageHeader } from "../../../shared/components/PageHeader";
import { RequirePermission } from "../../../shared/components/RequirePermission";
import { SectionCard } from "../../../shared/components/SectionCard";
import { useUiStore } from "../../../stores/uiStore";
import { useAuthStore } from "../../../stores/authStore";
import { ALL_PERMISSIONS } from "../permissions";
import { archiveRole, archiveUser, saveRole, saveUser } from "../services/authService";
import { usePermission } from "../hooks/useAuth";

type UserForm = {
  id?: string;
  username: string;
  displayName: string;
  roleId: string;
  employeeId: string;
  isActive: boolean;
};

type RoleForm = {
  id?: string;
  name: string;
  description: string;
  permissions: PermissionKey[];
};

export function UsersPage() {
  const notify = useUiStore((state) => state.notify);
  const canManage = usePermission("users.manage");
  const currentUserId = useAuthStore((state) => state.currentUserId);
  const [tab, setTab] = useState<"users" | "roles">("users");
  const [userForm, setUserForm] = useState<UserForm | null>(null);
  const [roleForm, setRoleForm] = useState<RoleForm | null>(null);
  const [archivingUser, setArchivingUser] = useState<User | null>(null);
  const [archivingRole, setArchivingRole] = useState<Role | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const data = useLiveQuery(async () => {
    const [users, roles, employees] = await Promise.all([
      laundryDb.users.toArray(),
      laundryDb.roles.toArray(),
      laundryDb.employees.toArray(),
    ]);
    return {
      users: users.filter((user) => user.deletedAt === null).sort((a, b) => a.displayName.localeCompare(b.displayName)),
      roles: roles.filter((role) => role.deletedAt === null).sort((a, b) => a.name.localeCompare(b.name)),
      employees: employees.filter((employee) => employee.deletedAt === null),
    };
  }, []);

  const roleName = (id: string) => data?.roles.find((role) => role.id === id)?.name ?? "Unknown";
  const groups = Array.from(new Set(ALL_PERMISSIONS.map((item) => item.group)));
  const linkedEmployeeIds = new Set(
    (data?.users ?? [])
      .filter((user) => user.id !== userForm?.id && user.employeeId)
      .map((user) => user.employeeId as string),
  );

  const handleSaveUser = async () => {
    if (!userForm || saving) return;
    setSaving(true);
    setError(null);
    try {
      await saveUser({
        id: userForm.id,
        username: userForm.username,
        displayName: userForm.displayName,
        roleId: userForm.roleId,
        employeeId: userForm.employeeId === "" ? null : userForm.employeeId,
        isActive: userForm.isActive,
      });
      notify(userForm.id ? "User updated." : "User created.", "success");
      setUserForm(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRole = async () => {
    if (!roleForm || saving) return;
    setSaving(true);
    setError(null);
    try {
      await saveRole({
        id: roleForm.id,
        name: roleForm.name,
        description: roleForm.description,
        permissions: roleForm.permissions,
      });
      notify(roleForm.id ? "Role updated." : "Role created.", "success");
      setRoleForm(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  };

  return (
    <RequirePermission permission="users.view">
      <Stack spacing={{ xs: 2, sm: 3 }}>
        <PageHeader
          title="Users & Roles"
          subtitle="Simulated authentication with permission-based roles. SystemAdmin bypasses all permission checks."
        />
        {!canManage ? <Alert severity="info">You have read-only access to users and roles.</Alert> : null}
        <Tabs value={tab} onChange={(_e, value) => setTab(value)}>
          <Tab value="users" label={`Users (${data?.users.length ?? 0})`} />
          <Tab value="roles" label={`Roles (${data?.roles.length ?? 0})`} />
        </Tabs>
        {tab === "users" ? (
          <SectionCard sx={{ p: 0, overflow: "hidden" }}>
            <Stack direction="row" sx={{ justifyContent: "flex-end", p: 2 }}>
              <Button
                variant="contained"
                size="small"
                startIcon={<AddIcon />}
                disabled={!canManage || !data || data.roles.length === 0}
                onClick={() =>
                  setUserForm({
                    username: "",
                    displayName: "",
                    roleId: data?.roles[0]?.id ?? "",
                    employeeId: "",
                    isActive: true,
                  })
                }
              >
                Add user
              </Button>
            </Stack>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>User</TableCell>
                    <TableCell>Role</TableCell>
                    <TableCell>Employee link</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {(data?.users ?? []).map((user) => (
                    <TableRow key={user.id}>
                      <TableCell>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>{user.displayName}</Typography>
                        <Typography variant="caption" color="text.secondary">@{user.username}</Typography>
                      </TableCell>
                      <TableCell>
                        <Chip
                          size="small"
                          label={roleName(user.roleId)}
                          color={data?.roles.find((role) => role.id === user.roleId)?.isSuperAdmin ? "primary" : "default"}
                          variant="outlined"
                        />
                      </TableCell>
                      <TableCell>{data?.employees.find((employee) => employee.id === user.employeeId)?.name ?? "—"}</TableCell>
                      <TableCell>{user.isActive ? "Active" : "Inactive"}</TableCell>
                      <TableCell align="right">
                        <Button
                          size="small"
                          startIcon={<EditOutlinedIcon />}
                          disabled={!canManage}
                          onClick={() =>
                            setUserForm({
                              id: user.id,
                              username: user.username,
                              displayName: user.displayName,
                              roleId: user.roleId,
                              employeeId:
                                user.employeeId &&
                                data?.employees.some((employee) => employee.id === user.employeeId)
                                  ? user.employeeId
                                  : "",
                              isActive: user.isActive,
                            })
                          }
                        >
                          Edit
                        </Button>
                        <Button
                          size="small"
                          color="error"
                          startIcon={<DeleteOutlineIcon />}
                          disabled={!canManage || user.id === currentUserId}
                          onClick={() => setArchivingUser(user)}
                        >
                          Archive
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </SectionCard>
        ) : (
          <Stack spacing={2}>
            <Stack direction="row" sx={{ justifyContent: "flex-end" }}>
              <Button
                variant="contained"
                size="small"
                startIcon={<AddIcon />}
                disabled={!canManage}
                onClick={() => setRoleForm({ name: "", description: "", permissions: [] })}
              >
                Add role
              </Button>
            </Stack>
            {(data?.roles ?? []).map((role) => (
              <SectionCard key={role.id} sx={{ p: 2 }}>
                <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ justifyContent: "space-between" }}>
                  <Box>
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap" }}>
                      <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{role.name}</Typography>
                      {role.isSuperAdmin ? <Chip size="small" color="primary" label="Bypass all permissions" /> : null}
                      {role.isSystem ? <Chip size="small" label="System" variant="outlined" /> : null}
                    </Stack>
                    <Typography variant="body2" color="text.secondary">{role.description || "No description"}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {role.isSuperAdmin ? "Always allowed: every permission is granted by isSuperAdmin." : role.permissions.length === 0 ? "No permissions" : `${role.permissions.length} permissions`}
                    </Typography>
                  </Box>
                  <Stack direction="row" spacing={1}>
                    <Button
                      size="small"
                      startIcon={<EditOutlinedIcon />}
                      disabled={!canManage || role.isSuperAdmin}
                      onClick={() =>
                        setRoleForm({
                          id: role.id,
                          name: role.name,
                          description: role.description,
                          permissions: [...role.permissions],
                        })
                      }
                    >
                      Edit
                    </Button>
                    <Button
                      size="small"
                      color="error"
                      startIcon={<DeleteOutlineIcon />}
                      disabled={!canManage || role.isSystem || role.isSuperAdmin}
                      onClick={() => setArchivingRole(role)}
                    >
                      Archive
                    </Button>
                  </Stack>
                </Stack>
                {!role.isSuperAdmin ? (
                  <Stack direction="row" spacing={0.5} sx={{ flexWrap: "wrap", gap: 0.5, mt: 1 }}>
                    {role.permissions.slice(0, 12).map((permission) => (
                      <Chip key={permission} size="small" label={permission} variant="outlined" />
                    ))}
                    {role.permissions.length > 12 ? <Chip size="small" label={`+${role.permissions.length - 12}`} /> : null}
                  </Stack>
                ) : null}
              </SectionCard>
            ))}
          </Stack>
        )}

        <FormDialog
          open={userForm !== null}
          onClose={() => setUserForm(null)}
          title={userForm?.id ? "Edit user" : "Add user"}
          error={error}
          busy={saving}
          confirmLabel="Save user"
          onConfirm={handleSaveUser}
          maxWidth="sm"
        >
          {userForm ? (
            <Stack spacing={2}>
              <TextField label="Username" size="small" fullWidth value={userForm.username} onChange={(e) => setUserForm({ ...userForm, username: e.target.value })} />
              <TextField label="Display name" size="small" fullWidth value={userForm.displayName} onChange={(e) => setUserForm({ ...userForm, displayName: e.target.value })} />
              <FormControl fullWidth size="small">
                <InputLabel id="user-role-label">Role</InputLabel>
                <Select labelId="user-role-label" label="Role" value={userForm.roleId} onChange={(e) => setUserForm({ ...userForm, roleId: e.target.value })}>
                  {(data?.roles ?? []).map((role) => (
                    <MenuItem key={role.id} value={role.id}>{role.name}</MenuItem>
                  ))}
                </Select>
              </FormControl>
              <FormControl fullWidth size="small">
                <InputLabel id="user-employee-label">Linked employee (optional)</InputLabel>
                <Select labelId="user-employee-label" label="Linked employee (optional)" value={userForm.employeeId} onChange={(e) => setUserForm({ ...userForm, employeeId: e.target.value })}>
                  <MenuItem value="">None</MenuItem>
                  {(data?.employees ?? [])
                    .filter(
                      (employee) =>
                        !linkedEmployeeIds.has(employee.id) &&
                        (employee.isActive || employee.id === userForm.employeeId),
                    )
                    .map((employee) => (
                      <MenuItem key={employee.id} value={employee.id}>
                        {employee.name}
                        {employee.isActive ? "" : " (inactive)"}
                      </MenuItem>
                    ))}
                </Select>
              </FormControl>
              <Typography variant="caption" color="text.secondary">
                Each employee can be linked to only one user.
              </Typography>
              <FormControlLabel control={<Switch checked={userForm.isActive} onChange={(e) => setUserForm({ ...userForm, isActive: e.target.checked })} />} label="Active" />
            </Stack>
          ) : null}
        </FormDialog>

        <FormDialog
          open={roleForm !== null}
          onClose={() => setRoleForm(null)}
          title={roleForm?.id ? "Edit role" : "Add role"}
          error={error}
          busy={saving}
          confirmLabel="Save role"
          onConfirm={handleSaveRole}
          maxWidth="md"
        >
          {roleForm ? (
            <Stack spacing={2}>
              <TextField label="Role name" size="small" fullWidth value={roleForm.name} onChange={(e) => setRoleForm({ ...roleForm, name: e.target.value })} />
              <TextField label="Description" size="small" fullWidth value={roleForm.description} onChange={(e) => setRoleForm({ ...roleForm, description: e.target.value })} />
              <Typography variant="subtitle2">Permissions</Typography>
              {groups.map((group) => (
                <Box key={group}>
                  <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, textTransform: "uppercase" }}>{group}</Typography>
                  <Stack direction="row" sx={{ flexWrap: "wrap", columnGap: 1.5 }}>
                    {ALL_PERMISSIONS.filter((permission) => permission.group === group).map((permission) => (
                      <FormControlLabel
                        key={permission.key}
                        label={<Typography variant="body2">{permission.label}</Typography>}
                        control={
                          <Checkbox
                            size="small"
                            checked={roleForm.permissions.includes(permission.key)}
                            onChange={(event) => {
                              const next = event.target.checked
                                ? [...roleForm.permissions, permission.key]
                                : roleForm.permissions.filter((key) => key !== permission.key);
                              setRoleForm({ ...roleForm, permissions: next });
                            }}
                          />
                        }
                      />
                    ))}
                  </Stack>
                </Box>
              ))}
            </Stack>
          ) : null}
        </FormDialog>

        <ConfirmDialog
          open={archivingUser !== null}
          onClose={() => setArchivingUser(null)}
          title="Archive user"
          description={`Archive ${archivingUser?.displayName ?? "this user"}? They will no longer appear in Login As, but can be restored from Trash.`}
          confirmLabel="Archive user"
          onConfirm={async () => {
            if (!archivingUser) return;
            await archiveUser(archivingUser.id);
            notify("User archived.", "success");
          }}
        />
        <ConfirmDialog
          open={archivingRole !== null}
          onClose={() => setArchivingRole(null)}
          title="Archive role"
          description={`Archive ${archivingRole?.name ?? "this role"}? Active users must be reassigned first.`}
          confirmLabel="Archive role"
          onConfirm={async () => {
            if (!archivingRole) return;
            await archiveRole(archivingRole.id);
            notify("Role archived.", "success");
          }}
        />
      </Stack>
    </RequirePermission>
  );
}
