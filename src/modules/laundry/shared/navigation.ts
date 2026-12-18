import type { Route } from "next";
import type { SvgIconComponent } from "@mui/icons-material";
import AccountBalanceWalletOutlined from "@mui/icons-material/AccountBalanceWalletOutlined";
import AdminPanelSettingsOutlined from "@mui/icons-material/AdminPanelSettingsOutlined";
import AssessmentOutlined from "@mui/icons-material/AssessmentOutlined";
import BadgeOutlined from "@mui/icons-material/BadgeOutlined";
import DeleteSweepOutlined from "@mui/icons-material/DeleteSweepOutlined";
import DevicesOutlined from "@mui/icons-material/DevicesOutlined";
import DryCleaningOutlined from "@mui/icons-material/DryCleaningOutlined";
import FactCheckOutlined from "@mui/icons-material/FactCheckOutlined";
import HistoryOutlined from "@mui/icons-material/HistoryOutlined";
import Inventory2Outlined from "@mui/icons-material/Inventory2Outlined";
import LocalOfferOutlined from "@mui/icons-material/LocalOfferOutlined";
import LoyaltyOutlined from "@mui/icons-material/LoyaltyOutlined";
import PaymentsOutlined from "@mui/icons-material/PaymentsOutlined";
import PeopleOutlined from "@mui/icons-material/PeopleOutlined";
import ReceiptLongOutlined from "@mui/icons-material/ReceiptLongOutlined";
import SettingsOutlined from "@mui/icons-material/SettingsOutlined";
import SpaceDashboardOutlined from "@mui/icons-material/SpaceDashboardOutlined";
import type { PermissionKey } from "../db/types";

export type LaundryNavItem = {
  label: string;
  href: Route;
  icon: SvgIconComponent;
  permission?: PermissionKey;
};

export type LaundryNavGroup = {
  id: string;
  label: string;
  items: readonly LaundryNavItem[];
};

export const LAUNDRY_NAV_GROUPS: readonly LaundryNavGroup[] = [
  {
    id: "overview",
    label: "Overview",
    items: [
      {
        label: "Dashboard",
        href: "/modules/laundry",
        icon: SpaceDashboardOutlined,
        permission: "dashboard.view",
      },
    ],
  },
  {
    id: "operations",
    label: "Operations",
    items: [
      { label: "Orders", href: "/modules/laundry/orders", icon: ReceiptLongOutlined, permission: "orders.view" },
      { label: "Fulfillment", href: "/modules/laundry/fulfillment", icon: FactCheckOutlined, permission: "fulfillment.view" },
      { label: "Customers", href: "/modules/laundry/customers", icon: PeopleOutlined, permission: "customers.view" },
      { label: "Employees", href: "/modules/laundry/employees", icon: BadgeOutlined, permission: "employees.view" },
      { label: "Machines", href: "/modules/laundry/machines", icon: DevicesOutlined, permission: "machines.view" },
    ],
  },
  {
    id: "catalog",
    label: "Catalog",
    items: [{ label: "Catalog", href: "/modules/laundry/catalog", icon: DryCleaningOutlined, permission: "catalog.view" }],
  },
  {
    id: "stock",
    label: "Stock",
    items: [{ label: "Inventory", href: "/modules/laundry/inventory", icon: Inventory2Outlined, permission: "inventory.view" }],
  },
  {
    id: "pricing",
    label: "Pricing",
    items: [
      { label: "Discounts", href: "/modules/laundry/discounts", icon: LocalOfferOutlined, permission: "discounts.view" },
      { label: "Loyalty & Packages", href: "/modules/laundry/loyalty", icon: LoyaltyOutlined, permission: "loyalty.view" },
    ],
  },
  {
    id: "finance",
    label: "Finance",
    items: [
      { label: "Payments", href: "/modules/laundry/payments", icon: PaymentsOutlined, permission: "payments.view" },
      { label: "Expenses", href: "/modules/laundry/expenses", icon: AccountBalanceWalletOutlined, permission: "finance.expenses" },
      { label: "Cash Drawer", href: "/modules/laundry/cash-drawer", icon: PaymentsOutlined, permission: "finance.drawer" },
      { label: "Reports", href: "/modules/laundry/reports", icon: AssessmentOutlined, permission: "reports.view" },
    ],
  },
  {
    id: "admin",
    label: "Administration",
    items: [
      { label: "Users & Roles", href: "/modules/laundry/users", icon: AdminPanelSettingsOutlined, permission: "users.view" },
      { label: "Activity Log", href: "/modules/laundry/activity", icon: HistoryOutlined, permission: "audit.view" },
      { label: "Settings", href: "/modules/laundry/settings", icon: SettingsOutlined, permission: "settings.view" },
      { label: "Trash", href: "/modules/laundry/trash", icon: DeleteSweepOutlined, permission: "trash.view" },
    ],
  },
];

export const CATALOG_HREF: Route = "/";
