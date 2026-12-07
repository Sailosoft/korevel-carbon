export { DashboardPage } from "./components/DashboardPage";
export { useDashboardData } from "./hooks/useDashboard";
export {
  computeCollectedToday,
  computeOrdersToday,
  computeOutstanding,
  computeStatusCounts,
} from "./services/dashboardStats";
export type { DashboardData, DashboardLowStockRow, DashboardOrderRow } from "./services/dashboardStats";
