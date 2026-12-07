"use client";

import Link from "next/link";
import type { Route } from "next";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Divider from "@mui/material/Divider";
import Grid from "@mui/material/Grid";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { formatQuantity } from "../../../lib/format";
import { formatMoney } from "../../../lib/money";
import { EmptyState } from "../../../shared/components/EmptyState";
import { PageHeader } from "../../../shared/components/PageHeader";
import { SectionCard } from "../../../shared/components/SectionCard";
import { StatCard } from "../../../shared/components/StatCard";
import { ITEM_UNIT_LABEL } from "../../catalog/types";
import { OrderStatusChip } from "../../orders/components/OrderChips";
import { ORDER_STATUSES, ORDER_STATUS_LABEL } from "../../orders/types";
import { useDashboardData } from "../hooks/useDashboard";

const QUICK_LINKS: { label: string; href: Route }[] = [
  { label: "Orders", href: "/modules/laundry/orders" },
  { label: "Customers", href: "/modules/laundry/customers" },
  { label: "Catalog", href: "/modules/laundry/catalog" },
  { label: "Inventory", href: "/modules/laundry/inventory" },
  { label: "Discounts", href: "/modules/laundry/discounts" },
  { label: "Payments", href: "/modules/laundry/payments" },
];

export function DashboardPage() {
  const data = useDashboardData();

  return (
    <Stack spacing={3}>
      <PageHeader
        title="Dashboard"
        subtitle="Live rollup of orders, collections, and stock computed from the offline database."
        actions={
          <Button component={Link} href="/modules/laundry/orders" variant="contained">
            Open orders
          </Button>
        }
      />

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <StatCard
            label="Orders today"
            value={data?.ordersToday ?? "—"}
            hint="Created since midnight"
            accent="#0f766e"
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <StatCard
            label="Collected today"
            value={data ? formatMoney(data.collectedToday) : "—"}
            hint="Payments minus refunds"
            accent="#15803d"
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <StatCard
            label="Outstanding"
            value={data ? formatMoney(data.outstanding) : "—"}
            hint="Open orders"
            accent="#b45309"
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <StatCard
            label="Low stock"
            value={data?.lowStockCount ?? "—"}
            hint="Items at or below reorder level"
            accent="#b91c1c"
          />
        </Grid>
      </Grid>

      <SectionCard sx={{ p: 2 }}>
        <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap" }}>
          {ORDER_STATUSES.map((status) => (
            <Typography key={status} variant="body2" color="text.secondary">
              {ORDER_STATUS_LABEL[status]}: <strong>{data?.statusCounts[status] ?? "—"}</strong>
            </Typography>
          ))}
        </Stack>
      </SectionCard>

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, lg: 7 }}>
          <SectionCard sx={{ p: 2.5, height: "100%" }}>
            <Stack spacing={2}>
              <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center" }}>
                <Typography variant="h6" component="h2">
                  Recent orders
                </Typography>
                <Button component={Link} href="/modules/laundry/orders" size="small">
                  View all
                </Button>
              </Stack>
              <Divider />
              {data === undefined ? (
                <Box sx={{ py: 6, display: "grid", placeItems: "center" }}>
                  <CircularProgress size={28} />
                </Box>
              ) : data.recentOrders.length === 0 ? (
                <EmptyState
                  title="No orders yet"
                  description="Create a customer and open the first order."
                />
              ) : (
                <Stack divider={<Divider flexItem />} spacing={1.5}>
                  {data.recentOrders.map((row) => (
                    <Stack
                      key={row.order.id}
                      direction={{ xs: "column", sm: "row" }}
                      spacing={1}
                      sx={{
                        justifyContent: "space-between",
                        alignItems: { xs: "flex-start", sm: "center" },
                      }}
                    >
                      <Stack spacing={0.25}>
                        <Link
                          href={`/modules/laundry/orders/${row.order.id}` as Route}
                          style={{ color: "inherit", textDecoration: "none" }}
                        >
                          <Typography variant="body2" sx={{ fontWeight: 700 }}>
                            {row.order.orderNumber}
                          </Typography>
                        </Link>
                        <Typography variant="caption" color="text.secondary">
                          {row.customerName}
                        </Typography>
                      </Stack>
                      <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
                        <OrderStatusChip status={row.order.status} />
                        <Typography variant="body2" sx={{ fontWeight: 700 }}>
                          {formatMoney(row.order.total)}
                        </Typography>
                        <Typography
                          variant="caption"
                          color={row.outstanding > 0 ? "warning.main" : "success.main"}
                        >
                          {formatMoney(row.outstanding)} due
                        </Typography>
                      </Stack>
                    </Stack>
                  ))}
                </Stack>
              )}
            </Stack>
          </SectionCard>
        </Grid>

        <Grid size={{ xs: 12, lg: 5 }}>
          <SectionCard sx={{ p: 2.5, height: "100%" }}>
            <Stack spacing={2}>
              <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center" }}>
                <Typography variant="h6" component="h2">
                  Low stock
                </Typography>
                <Button component={Link} href="/modules/laundry/inventory" size="small">
                  Manage stock
                </Button>
              </Stack>
              <Divider />
              {data === undefined ? (
                <Box sx={{ py: 6, display: "grid", placeItems: "center" }}>
                  <CircularProgress size={28} />
                </Box>
              ) : data.lowStockItems.length === 0 ? (
                <EmptyState
                  title="Stock is healthy"
                  description="No items are at or below their reorder level."
                />
              ) : (
                <Stack divider={<Divider flexItem />} spacing={1.5}>
                  {data.lowStockItems.map((row) => (
                    <Stack
                      key={row.item.id}
                      direction="row"
                      spacing={1}
                      sx={{ justifyContent: "space-between", alignItems: "center" }}
                    >
                      <Stack spacing={0.25}>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                          {row.item.name}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {formatQuantity(row.onHand, ITEM_UNIT_LABEL[row.item.unit])} on hand ·{" "}
                          {formatQuantity(row.reserved, ITEM_UNIT_LABEL[row.item.unit])} reserved
                        </Typography>
                      </Stack>
                      <Typography variant="caption" color="warning.main" sx={{ fontWeight: 700 }}>
                        reorder {row.item.reorderLevel === null ? "—" : formatQuantity(row.item.reorderLevel, ITEM_UNIT_LABEL[row.item.unit])}
                      </Typography>
                    </Stack>
                  ))}
                </Stack>
              )}
            </Stack>
          </SectionCard>
        </Grid>
      </Grid>

      <SectionCard sx={{ p: 2 }}>
        <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap" }}>
          <Typography variant="body2" color="text.secondary" sx={{ alignSelf: "center" }}>
            Quick links:
          </Typography>
          {QUICK_LINKS.map((link) => (
            <Button key={link.href} component={Link} href={link.href} size="small">
              {link.label}
            </Button>
          ))}
        </Stack>
      </SectionCard>
    </Stack>
  );
}
