"use client";

import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import FileDownloadOutlinedIcon from "@mui/icons-material/FileDownloadOutlined";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import FormControl from "@mui/material/FormControl";
import Grid from "@mui/material/Grid";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";
import { laundryDb } from "../../../db/database";
import { downloadCsv, moneyValue } from "../../../lib/csv";
import {
  createDateRange,
  isWithinDateRange,
  resolveDateRange,
  type DateRangeValue,
} from "../../../lib/dateRange";
import { formatDateTime } from "../../../lib/format";
import { DateRangeField } from "../../../shared/components/DateRangeField";
import { PageHeader } from "../../../shared/components/PageHeader";
import { RequirePermission } from "../../../shared/components/RequirePermission";
import { SectionCard } from "../../../shared/components/SectionCard";
import { StatCard } from "../../../shared/components/StatCard";
import { useUiStore } from "../../../stores/uiStore";
import { usePermission } from "../../auth/hooks/useAuth";
import {
  buildBreakdown,
  buildCollectedTrend,
  buildProfitReport,
  buildSalesByPeriod,
  buildTaxSummary,
  type BreakdownDimension,
  type Bucket,
  type ReportData,
} from "../services/reportBuilders";

type ReportTab = "sales" | "breakdown" | "tax" | "profit" | "collections" | "garments";

const money = (minor: number) => moneyValue(minor);

export function ReportsPage() {
  const notify = useUiStore((state) => state.notify);
  const canExport = usePermission("reports.export");
  const [tab, setTab] = useState<ReportTab>("sales");
  const [range, setRange] = useState<DateRangeValue>(createDateRange);
  const [bucket, setBucket] = useState<Bucket>("Day");
  const [dimension, setDimension] = useState<BreakdownDimension>("Service");

  const data = useLiveQuery(async (): Promise<ReportData> => {
    const [orders, orderLines, payments, refunds, customers, employees, services, items, tags, orderTags, lineEmployees, categories] =
      await Promise.all([
        laundryDb.orders.toArray(),
        laundryDb.orderLines.toArray(),
        laundryDb.payments.toArray(),
        laundryDb.refunds.toArray(),
        laundryDb.customers.toArray(),
        laundryDb.employees.toArray(),
        laundryDb.services.toArray(),
        laundryDb.items.toArray(),
        laundryDb.tags.toArray(),
        laundryDb.orderTags.toArray(),
        laundryDb.orderLineEmployees.toArray(),
        laundryDb.categories.toArray(),
      ]);
    return { orders, orderLines, payments, refunds, customers, employees, services, items, tags, orderTags, lineEmployees, categories };
  }, []);

  const garmentRows = useLiveQuery(async () => {
    const [garments, issues, orders] = await Promise.all([
      laundryDb.garments.toArray(),
      laundryDb.garmentIssues.toArray(),
      laundryDb.orders.toArray(),
    ]);
    const garmentsById = new Map(garments.map((garment) => [garment.id, garment]));
    const ordersById = new Map(orders.map((order) => [order.id, order]));
    return issues
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((issue) => {
        const garment = garmentsById.get(issue.garmentId);
        return {
          issue,
          tagCode: garment?.tagCode ?? "—",
          defectNotes: garment?.defectNotes ?? "",
          stainNotes: garment?.stainNotes ?? "",
          conditionNotes: garment?.conditionNotes ?? "",
          orderNumber: ordersById.get(issue.orderId)?.orderNumber ?? "—",
        };
      });
  }, []);

  const resolvedRange = useMemo(() => resolveDateRange(range), [range]);
  const filteredGarmentIssues = useMemo(
    () =>
      (garmentRows ?? []).filter((row) =>
        resolvedRange ? isWithinDateRange(row.issue.createdAt, resolvedRange) : true,
      ),
    [garmentRows, resolvedRange],
  );

  const report = useMemo(() => {
    if (!data) return null;
    return {
      sales: buildSalesByPeriod(data, range, bucket),
      breakdown: buildBreakdown(data, range, dimension),
      tax: buildTaxSummary(data, range),
      profit: buildProfitReport(data, range),
      collections: buildCollectedTrend(data, range, bucket),
    };
  }, [data, range, bucket, dimension]);

  const exportCurrent = () => {
    if (!report) return;
    try {
      if (tab === "sales") {
        downloadCsv(
          "sales-by-period",
          ["Bucket", "Orders", "Sales (PHP)", "Tax (PHP)", "Refunds (PHP)", "Revenue (PHP)", "Collected (PHP)"],
          report.sales.map((row) => [row.key, row.orders, money(row.sales), money(row.tax), money(row.refunds), money(row.revenue), money(row.collected)]),
        );
      } else if (tab === "breakdown") {
        downloadCsv(
          `breakdown-${dimension.toLowerCase()}`,
          [dimension, "Quantity", "Lines", "Gross (PHP)", "Discounts (PHP)", "Tax (PHP)", "Net (PHP)", "COGS (PHP)", "Profit (PHP)"],
          report.breakdown.map((row) => [row.label, row.quantity, row.lines, money(row.gross), money(row.discounts), money(row.tax), money(row.net), money(row.cogs), money(row.profit)]),
        );
      } else if (tab === "tax") {
        downloadCsv(
          "tax-summary",
          ["Tax rate (%)", "Taxable net (PHP)", "Tax (PHP)", "Gross (PHP)"],
          report.tax.map((row) => [row.rate, money(row.taxableNet), money(row.tax), money(row.gross)]),
        );
      } else if (tab === "profit") {
        downloadCsv(
          "profit-report",
          ["Scope", "Revenue (PHP)", "COGS (PHP)", "Profit (PHP)", "Margin (%)"],
          report.profit.map((row) => [row.label, money(row.revenue), money(row.cogs), money(row.profit), row.margin.toFixed(2)]),
        );
      } else if (tab === "collections") {
        downloadCsv(
          "collections-trend",
          ["Bucket", "Captured (PHP)", "Refunds (PHP)", "Net collected (PHP)"],
          report.collections.map((row) => [row.key, money(row.captured), money(row.refunds), money(row.net)]),
        );
      } else {
        downloadCsv(
          "garment-issues",
          ["Created", "Order", "Tag", "Type", "Note", "Defect notes", "Stain notes", "Condition notes", "Status", "Reported by", "Resolved by"],
          filteredGarmentIssues.map((row) => [
            row.issue.createdAt,
            row.orderNumber,
            row.tagCode,
            row.issue.type,
            row.issue.note,
            row.defectNotes,
            row.stainNotes,
            row.conditionNotes,
            row.issue.status,
            row.issue.reportedByActorName,
            row.issue.resolvedByActorName ?? "",
          ]),
        );
      }
      notify("CSV exported.", "success");
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : String(cause), "error");
    }
  };

  const maxNet = Math.max(1, ...(report?.collections ?? []).map((row) => Math.abs(row.net)));
  const legacyCostWarning = report ? report.profit.every((row) => row.cogs === 0 && row.revenue > 0) : false;

  return (
    <RequirePermission permission="reports.view">
      <Stack spacing={{ xs: 2, sm: 3 }}>
        <PageHeader
          title="Reports"
          subtitle="Sales by period, breakdown dimensions, tax summary, profit/margin and money-collected trends — all exportable to CSV."
          actions={
            canExport ? (
              <Button variant="contained" startIcon={<FileDownloadOutlinedIcon />} onClick={exportCurrent} disabled={!report}>
                Export {tab} CSV
              </Button>
            ) : null
          }
        />
        <SectionCard sx={{ p: 2 }}>
          <Grid container spacing={2} sx={{ alignItems: "flex-end" }}>
            <Grid size={{ xs: 12, md: 6 }}>
              <DateRangeField value={range} onChange={setRange} />
            </Grid>
            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
              <FormControl fullWidth size="small">
                <InputLabel id="report-bucket-label">Trend bucket</InputLabel>
                <Select labelId="report-bucket-label" label="Trend bucket" value={bucket} onChange={(e) => setBucket(e.target.value as Bucket)}>
                  <MenuItem value="Hour">Hour</MenuItem>
                  <MenuItem value="Day">Day</MenuItem>
                  <MenuItem value="Week">Week</MenuItem>
                  <MenuItem value="Month">Month</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
              <FormControl fullWidth size="small" disabled={tab !== "breakdown"}>
                <InputLabel id="report-dimension-label">Breakdown dimension</InputLabel>
                <Select labelId="report-dimension-label" label="Breakdown dimension" value={dimension} onChange={(e) => setDimension(e.target.value as BreakdownDimension)}>
                  {(["Service", "Item", "Employee", "Customer", "Tag", "Category"] as BreakdownDimension[]).map((option) => (
                    <MenuItem key={option} value={option}>{option}</MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
          </Grid>
        </SectionCard>

        <Tabs value={tab} variant="scrollable" scrollButtons="auto" onChange={(_e, value: ReportTab) => setTab(value)}>
          <Tab value="sales" label="Sales by period" />
          <Tab value="breakdown" label="By service/item/employee/customer/tag" />
          <Tab value="tax" label="Tax summary" />
          <Tab value="profit" label="Profit & margin" />
          <Tab value="collections" label="Money collected trend" />
          <Tab value="garments" label="Garment issues" />
        </Tabs>

        {!report ? <Typography variant="body2" color="text.secondary">Loading report data…</Typography> : null}

        {report && tab === "sales" ? (
          <>
            <Grid container spacing={{ xs: 2, sm: 3 }}>
              <Grid size={{ xs: 12, sm: 3 }}><StatCard label="Sales (ex-tax)" value={`₱${money(report.sales.reduce((s, r) => s + r.sales, 0))}`} hint="Subtotal − order discounts + shipping" accent="#0f766e" /></Grid>
              <Grid size={{ xs: 12, sm: 3 }}><StatCard label="Tax" value={`₱${money(report.sales.reduce((s, r) => s + r.tax, 0))}`} hint="Tax collected" accent="#0369a1" /></Grid>
              <Grid size={{ xs: 12, sm: 3 }}><StatCard label="Refunds" value={`₱${money(report.sales.reduce((s, r) => s + r.refunds, 0))}`} hint="Completed refunds" accent="#b45309" /></Grid>
              <Grid size={{ xs: 12, sm: 3 }}><StatCard label="Collected" value={`₱${money(report.sales.reduce((s, r) => s + r.collected, 0))}`} hint="Captured payments − refunds" accent="#6d28d9" /></Grid>
            </Grid>
            <ReportTable
              headers={["Period", "Orders", "Sales", "Tax", "Refunds", "Revenue", "Collected"]}
              rows={report.sales.map((row) => [
                row.key,
                String(row.orders),
                `₱${money(row.sales)}`,
                `₱${money(row.tax)}`,
                `₱${money(row.refunds)}`,
                `₱${money(row.revenue)}`,
                `₱${money(row.collected)}`,
              ])}
            />
          </>
        ) : null}

        {report && tab === "breakdown" ? (
          <ReportTable
            headers={[dimension, "Qty", "Lines", "Gross", "Discounts", "Tax", "Net", "COGS", "Profit"]}
            rows={report.breakdown.map((row) => [
              row.label,
              row.quantity.toFixed(2),
              row.lines.toFixed(2),
              `₱${money(row.gross)}`,
              `₱${money(row.discounts)}`,
              `₱${money(row.tax)}`,
              `₱${money(row.net)}`,
              `₱${money(row.cogs)}`,
              `₱${money(row.profit)}`,
            ])}
          />
        ) : null}

        {report && tab === "tax" ? (
          <ReportTable
            headers={["Tax rate", "Taxable net", "Tax", "Gross"]}
            rows={report.tax.map((row) => [`${row.rate}%`, `₱${money(row.taxableNet)}`, `₱${money(row.tax)}`, `₱${money(row.gross)}`])}
          />
        ) : null}

        {report && tab === "profit" ? (
          <>
            {legacyCostWarning ? (
              <Alert severity="warning">
                COGS is zero for current sales. Add unit costs in the catalog (and reorder/duplicate orders) so new line snapshots carry costs.
              </Alert>
            ) : null}
            <ReportTable
              headers={["Scope", "Revenue (ex-tax)", "COGS", "Gross profit", "Margin"]}
              rows={report.profit.map((row) => [
                row.label,
                `₱${money(row.revenue)}`,
                `₱${money(row.cogs)}`,
                `₱${money(row.profit)}`,
                `${row.margin.toFixed(1)}%`,
              ])}
            />
          </>
        ) : null}

        {tab === "garments" ? (
          <ReportTable
            headers={["Created", "Order / tag", "Type", "Note", "Garment notes", "Status", "Reported by"]}
            rows={filteredGarmentIssues.map((row) => [
              formatDateTime(row.issue.createdAt),
              `${row.orderNumber} · ${row.tagCode}`,
              row.issue.type,
              row.issue.note,
              [row.defectNotes && `Defect: ${row.defectNotes}`, row.stainNotes && `Stain: ${row.stainNotes}`, row.conditionNotes && `Condition: ${row.conditionNotes}`]
                .filter(Boolean)
                .join(" | ") || "—",
              row.issue.status,
              row.issue.reportedByActorName,
            ])}
          />
        ) : null}

        {report && tab === "collections" ? (
          <>
            <SectionCard sx={{ p: 2.5 }}>
              <Typography variant="subtitle2" sx={{ mb: 1.5 }}>Net money collected by {bucket.toLowerCase()}</Typography>
              {report.collections.length === 0 ? (
                <Typography variant="body2" color="text.secondary">No collections in this range.</Typography>
              ) : (
                <Stack spacing={1}>
                  {report.collections.map((row) => (
                    <Stack key={row.key} direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ alignItems: { xs: "stretch", sm: "center" } }}>
                      <Typography variant="caption" sx={{ width: 150, flexShrink: 0 }} color="text.secondary">{row.key}</Typography>
                      <Box sx={{ flex: 1, height: 14, bgcolor: "action.hover", borderRadius: 1, overflow: "hidden" }}>
                        <Box
                          sx={{
                            height: "100%",
                            width: `${Math.min(100, (Math.abs(row.net) / maxNet) * 100)}%`,
                            bgcolor: row.net >= 0 ? "success.main" : "error.main",
                          }}
                        />
                      </Box>
                      <Typography variant="body2" sx={{ width: 130, textAlign: "right", fontWeight: 600 }}>₱{money(row.net)}</Typography>
                    </Stack>
                  ))}
                </Stack>
              )}
            </SectionCard>
            <ReportTable
              headers={["Bucket", "Captured", "Refunds", "Net collected"]}
              rows={report.collections.map((row) => [row.key, `₱${money(row.captured)}`, `₱${money(row.refunds)}`, `₱${money(row.net)}`])}
            />
          </>
        ) : null}
      </Stack>
    </RequirePermission>
  );
}

function ReportTable({ headers, rows }: { headers: string[]; rows: string[][] }) {
  return (
    <SectionCard sx={{ p: 0, overflow: "hidden" }}>
      <TableContainer sx={{ maxHeight: 520 }}>
        <Table size="small" stickyHeader>
          <TableHead>
            <TableRow>
              {headers.map((header, index) => (
                <TableCell key={header} align={index === 0 ? "left" : "right"}>{header}</TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row, rowIndex) => (
              <TableRow key={rowIndex}>
                {row.map((cell, cellIndex) => (
                  <TableCell key={cellIndex} align={cellIndex === 0 ? "left" : "right"}>{cell}</TableCell>
                ))}
              </TableRow>
            ))}
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={headers.length}>
                  <Typography variant="body2" color="text.secondary">No data in this range.</Typography>
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
      </TableContainer>
    </SectionCard>
  );
}
