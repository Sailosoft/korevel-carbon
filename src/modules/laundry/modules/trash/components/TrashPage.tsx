"use client";

import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import RestoreOutlinedIcon from "@mui/icons-material/RestoreOutlined";
import DeleteForeverOutlinedIcon from "@mui/icons-material/DeleteForeverOutlined";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { formatDateTime } from "../../../lib/format";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { PageHeader } from "../../../shared/components/PageHeader";
import { RequirePermission } from "../../../shared/components/RequirePermission";
import { SectionCard } from "../../../shared/components/SectionCard";
import { useUiStore } from "../../../stores/uiStore";
import { usePermission } from "../../auth/hooks/useAuth";
import { listTrash, purgeTrashItem, restoreTrashItem, type TrashItem } from "../services/trashService";

export function TrashPage() {
  const notify = useUiStore((state) => state.notify);
  const canManage = usePermission("trash.manage");
  const items = useLiveQuery(() => listTrash(), []);
  const [search, setSearch] = useState("");
  const [storeFilter, setStoreFilter] = useState("");
  const [purging, setPurging] = useState<TrashItem | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const storeOptions = useMemo(
    () => Array.from(new Set((items ?? []).map((entry) => entry.storeKey))).sort(),
    [items],
  );
  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return (items ?? []).filter((entry) => {
      if (storeFilter && entry.storeKey !== storeFilter) return false;
      if (!needle) return true;
      return [entry.title, entry.subtitle, entry.storeLabel, entry.id].join(" ").toLowerCase().includes(needle);
    });
  }, [items, search, storeFilter]);

  const restore = async (entry: TrashItem) => {
    if (busyKey) return;
    setBusyKey(entry.key);
    try {
      await restoreTrashItem(entry.storeKey, entry.id);
      notify(`${entry.title} restored.`, "success");
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : String(cause), "error");
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <RequirePermission permission="trash.view">
      <Stack spacing={{ xs: 2, sm: 3 }}>
        <PageHeader
          title="Trash"
          subtitle="Soft-deleted and archived records. Restore to active data or permanently purge when safe."
        />
        {!canManage ? <Typography variant="body2" color="text.secondary">You have read-only access to trash. Use another role to restore or purge.</Typography> : null}
        <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
          <TextField label="Search trash" size="small" value={search} onChange={(e) => setSearch(e.target.value)} sx={{ flex: 1 }} />
          <FormControl size="small" sx={{ minWidth: 200 }}>
            <InputLabel id="trash-store-filter">Record type</InputLabel>
            <Select labelId="trash-store-filter" label="Record type" value={storeFilter} onChange={(e) => setStoreFilter(String(e.target.value))}>
              <MenuItem value="">All types</MenuItem>
              {storeOptions.map((store) => {
                const label = items?.find((entry) => entry.storeKey === store)?.storeLabel ?? store;
                return <MenuItem key={store} value={store}>{label}</MenuItem>;
              })}
            </Select>
          </FormControl>
        </Stack>
        <SectionCard sx={{ p: 0, overflow: "hidden" }}>
          <TableContainer sx={{ maxHeight: 620 }}>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell>Record</TableCell>
                  <TableCell>Type</TableCell>
                  <TableCell>Deleted</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filtered.map((entry) => (
                  <TableRow key={entry.key}>
                    <TableCell>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>{entry.title}</Typography>
                      <Typography variant="caption" color="text.secondary">{entry.subtitle}</Typography>
                    </TableCell>
                    <TableCell><Chip size="small" label={entry.storeLabel} variant="outlined" /></TableCell>
                    <TableCell>{formatDateTime(entry.deletedAt)}</TableCell>
                    <TableCell align="right">
                      <Button
                        size="small"
                        startIcon={<RestoreOutlinedIcon />}
                        disabled={!canManage || busyKey !== null}
                        onClick={() => void restore(entry)}
                      >
                        Restore
                      </Button>
                      <Button
                        size="small"
                        color="error"
                        startIcon={<DeleteForeverOutlinedIcon />}
                        disabled={!canManage || busyKey !== null}
                        onClick={() => setPurging(entry)}
                      >
                        Purge
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {items && filtered.length === 0 ? (
                  <TableRow><TableCell colSpan={4}><Typography variant="body2" color="text.secondary">Trash is empty.</Typography></TableCell></TableRow>
                ) : null}
              </TableBody>
            </Table>
          </TableContainer>
        </SectionCard>
        <Typography variant="body2" color="text.secondary">{filtered.length} trashed record(s)</Typography>
        <ConfirmDialog
          open={purging !== null}
          onClose={() => setPurging(null)}
          title="Delete forever"
          description={purging ? `Permanently purge ${purging.storeLabel.toLowerCase()} “${purging.title}”? This cannot be undone and is blocked if active records depend on it.` : undefined}
          confirmLabel="Delete forever"
          onConfirm={async () => {
            if (!purging) return;
            setBusyKey(purging.key);
            try {
              await purgeTrashItem(purging.storeKey, purging.id);
              notify(`${purging.title} permanently deleted.`, "success");
            } catch (cause) {
              notify(cause instanceof Error ? cause.message : String(cause), "error");
            } finally {
              setBusyKey(null);
            }
          }}
        />
      </Stack>
    </RequirePermission>
  );
}
