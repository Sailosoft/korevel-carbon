"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import SearchIcon from "@mui/icons-material/Search";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import InputAdornment from "@mui/material/InputAdornment";
import List from "@mui/material/List";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemText from "@mui/material/ListItemText";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { laundryDb } from "../../db/database";
import { searchEverything } from "../../modules/search/services/globalSearchService";

export function GlobalSearch({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const debounced = useDebouncedValue(query, 180);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const results = useLiveQuery(async () => {
    if (debounced.trim().length < 2) return [];
    const [orders, customers, contacts, items, services, garments] = await Promise.all([
      laundryDb.orders.toArray(),
      laundryDb.customers.toArray(),
      laundryDb.customerContacts.toArray(),
      laundryDb.items.toArray(),
      laundryDb.services.toArray(),
      laundryDb.garments.toArray(),
    ]);
    return searchEverything(debounced, { orders, customers, contacts, items, services, garments });
  }, [debounced]);

  const navigate = useCallback(
    (href: string) => {
      setOpen(false);
      setQuery("");
      router.push(href as never);
    },
    [router],
  );

  return (
    <>
      <Button
        color="inherit"
        variant="outlined"
        size="small"
        startIcon={<SearchIcon />}
        onClick={() => setOpen(true)}
        sx={{
          justifyContent: "flex-start",
          color: "text.secondary",
          borderColor: "divider",
          minWidth: compact ? 42 : 260,
          px: compact ? 1.5 : 2,
        }}
      >
        {compact ? null : (
          <Typography variant="body2" color="text.secondary" sx={{ flex: 1, textAlign: "left" }}>
            Search orders, customers, items…
          </Typography>
        )}
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle sx={{ pb: 1 }}>Global search</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5}>
            <TextField
              autoFocus
              fullWidth
              size="small"
              placeholder="Order number, customer, phone, SKU, garment tag…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && results && results.length > 0) {
                  event.preventDefault();
                  navigate(results[0].href);
                }
                if (event.key === "Escape") setOpen(false);
              }}
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon fontSize="small" />
                    </InputAdornment>
                  ),
                },
              }}
            />
            {debounced.trim().length < 2 ? (
              <Typography variant="body2" color="text.secondary">
                Type at least 2 characters. Ctrl/Cmd + K opens search from anywhere.
              </Typography>
            ) : results && results.length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                No matching records.
              </Typography>
            ) : (
              <List dense disablePadding sx={{ maxHeight: 380, overflowY: "auto" }}>
                {(results ?? []).map((result) => (
                  <ListItemButton
                    key={`${result.kind}-${result.id}`}
                    onClick={() => navigate(result.href)}
                    sx={{ borderRadius: 1.5 }}
                  >
                    <ListItemText
                      primary={
                        <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                          <Typography variant="caption" color="primary.main" sx={{ fontWeight: 700, minWidth: 60 }}>
                            {result.kind}
                          </Typography>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            {result.title}
                          </Typography>
                        </Stack>
                      }
                      secondary={result.subtitle}
                    />
                  </ListItemButton>
                ))}
              </List>
            )}
          </Stack>
        </DialogContent>
      </Dialog>
    </>
  );
}
