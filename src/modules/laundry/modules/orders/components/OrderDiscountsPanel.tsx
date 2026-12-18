"use client";

import Button from "@mui/material/Button";
import Divider from "@mui/material/Divider";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { AppliedDiscount, Discount, Order, OrderLine } from "../../../db/types";
import { formatMoney } from "../../../lib/money";
import { SectionCard } from "../../../shared/components/SectionCard";
import { DISCOUNT_SCOPE_LABEL } from "../../discounts/types";

type OrderDiscountsPanelProps = {
  order: Order;
  appliedDiscounts: AppliedDiscount[];
  discounts: Discount[];
  lines: OrderLine[];
  onApply: () => void;
  onRemove: (applied: AppliedDiscount) => void;
  onSyncAutomatic?: () => void;
};

export function OrderDiscountsPanel({
  order,
  appliedDiscounts,
  discounts,
  lines,
  onApply,
  onRemove,
  onSyncAutomatic,
}: OrderDiscountsPanelProps) {
  const discountsById = new Map(discounts.map((discount) => [discount.id, discount]));
  const linesById = new Map(lines.map((line) => [line.id, line]));

  return (
    <SectionCard sx={{ p: 2.5 }}>
      <Stack spacing={1.25}>
        <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center" }}>
          <Typography variant="h6" component="h2">
            Discounts
          </Typography>
          {order.status === "Draft" ? (
            <Stack direction="row" spacing={0.5}>
              {onSyncAutomatic ? (
                <Button size="small" color="inherit" onClick={onSyncAutomatic}>
                  Apply automatic
                </Button>
              ) : null}
              <Button size="small" onClick={onApply}>
                Apply discount
              </Button>
            </Stack>
          ) : null}
        </Stack>
        <Divider />
        {appliedDiscounts.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            No discounts applied.
          </Typography>
        ) : (
          appliedDiscounts.map((applied) => {
            const discount = discountsById.get(applied.discountId);
            const line = applied.orderLineId ? linesById.get(applied.orderLineId) : undefined;
            return (
              <Stack
                key={applied.id}
                direction={{ xs: "column", sm: "row" }}
                spacing={{ xs: 0.5, sm: 1 }}
                sx={{
                  justifyContent: "space-between",
                  alignItems: { xs: "flex-start", sm: "flex-start" },
                }}
              >
                <Stack spacing={0.25} sx={{ minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {discount?.code ?? "Archived discount"} · {discount?.name ?? ""}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {discount ? DISCOUNT_SCOPE_LABEL[discount.appliesTo] : "Discount"}
                    {line ? ` · ${line.description}` : ""}
                    {applied.source ? ` · ${applied.source}` : ""}
                    {applied.overrideReason ? ` · override: ${applied.overrideReason}` : ""}
                  </Typography>
                </Stack>
                <Stack
                  direction="row"
                  spacing={1}
                  sx={{ alignItems: "center", flexShrink: 0 }}
                >
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>
                    −{formatMoney(applied.amount)}
                  </Typography>
                  {order.status === "Draft" ? (
                    <Button size="small" color="error" onClick={() => onRemove(applied)}>
                      Remove
                    </Button>
                  ) : null}
                </Stack>
              </Stack>
            );
          })
        )}
      </Stack>
    </SectionCard>
  );
}
