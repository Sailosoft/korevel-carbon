"use client";

import { useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { laundryDb } from "../../../db/database";
import { useSettings } from "../../settings/hooks/useSettings";
import {
  GarmentTagLabels,
  InvoiceView,
  OrderSlipView,
  ReceiptView,
  ZReportView,
} from "./PrintViews";

function useAutoPrint(ready: boolean) {
  const params = useSearchParams();
  const printed = useRef(false);
  useEffect(() => {
    if (!ready || printed.current) return;
    if (params.get("auto") !== "1") return;
    printed.current = true;
    const timer = window.setTimeout(() => window.print(), 400);
    return () => window.clearTimeout(timer);
  }, [ready, params]);
}

function useOrderPrintData(orderId: string) {
  const settings = useSettings();
  const data = useLiveQuery(async () => {
    const order = await laundryDb.orders.get(orderId);
    if (!order || order.deletedAt !== null) return null;
    const [customer, contacts, lines, payments, refunds, garments] = await Promise.all([
      laundryDb.customers.get(order.customerId),
      laundryDb.customerContacts.where("customerId").equals(order.customerId).toArray(),
      laundryDb.orderLines.where("orderId").equals(order.id).toArray(),
      laundryDb.payments.where("orderId").equals(order.id).toArray(),
      laundryDb.refunds.where("orderId").equals(order.id).toArray(),
      laundryDb.garments.where("orderId").equals(order.id).toArray(),
    ]);
    return {
      order,
      customer: customer ?? null,
      contacts,
      lines: lines.filter((line) => line.deletedAt === null),
      payments,
      refunds,
      garments: garments.filter((garment) => garment.deletedAt === null),
    };
  }, [orderId]);
  return { settings, data };
}

export function OrderPrintPage({ orderId, variant }: { orderId: string; variant: "receipt" | "invoice" | "slip" | "tags" }) {
  const { settings, data } = useOrderPrintData(orderId);
  useAutoPrint(Boolean(settings && data));
  if (!data || !settings) {
    return <Box sx={{ p: 4 }}><Typography variant="body2">Loading print data…</Typography></Box>;
  }
  const props = { ...data, settings };
  if (variant === "receipt") return <ReceiptView {...props} />;
  if (variant === "invoice") return <InvoiceView {...props} />;
  if (variant === "slip") return <OrderSlipView {...props} />;
  return <GarmentTagLabels {...props} />;
}

export function ZReportPrintPage({ sessionId }: { sessionId: string }) {
  const settings = useSettings();
  const session = useLiveQuery(async () => {
    const record = await laundryDb.cashDrawerSessions.get(sessionId);
    return record ?? null;
  }, [sessionId]);
  useAutoPrint(Boolean(settings && session));
  if (!settings || session === undefined) {
    return <Box sx={{ p: 4 }}><Typography variant="body2">Loading Z-report…</Typography></Box>;
  }
  if (session === null) {
    return <Box sx={{ p: 4 }}><Typography variant="body2">This drawer session no longer exists.</Typography></Box>;
  }
  return <ZReportView session={session} settings={settings} />;
}
