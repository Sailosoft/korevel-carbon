import type { Route } from "next";
import type { SvgIconComponent } from "@mui/icons-material";
import BadgeOutlined from "@mui/icons-material/BadgeOutlined";
import DryCleaningOutlined from "@mui/icons-material/DryCleaningOutlined";
import FactCheckOutlined from "@mui/icons-material/FactCheckOutlined";
import Inventory2Outlined from "@mui/icons-material/Inventory2Outlined";
import LocalOfferOutlined from "@mui/icons-material/LocalOfferOutlined";
import PaymentsOutlined from "@mui/icons-material/PaymentsOutlined";
import PeopleOutlined from "@mui/icons-material/PeopleOutlined";
import ReceiptLongOutlined from "@mui/icons-material/ReceiptLongOutlined";
import SpaceDashboardOutlined from "@mui/icons-material/SpaceDashboardOutlined";

export type LaundryNavItem = { label: string; href: Route; icon: SvgIconComponent };

export type LaundryNavGroup = {
  id: string;
  label: string;
  items: readonly LaundryNavItem[];
};

export const LAUNDRY_NAV_GROUPS: readonly LaundryNavGroup[] = [
  {
    id: "overview",
    label: "Overview",
    items: [{ label: "Dashboard", href: "/modules/laundry", icon: SpaceDashboardOutlined }],
  },
  {
    id: "operations",
    label: "Operations",
    items: [
      { label: "Orders", href: "/modules/laundry/orders", icon: ReceiptLongOutlined },
      { label: "Fulfillment", href: "/modules/laundry/fulfillment", icon: FactCheckOutlined },
      { label: "Customers", href: "/modules/laundry/customers", icon: PeopleOutlined },
      { label: "Employees", href: "/modules/laundry/employees", icon: BadgeOutlined },
    ],
  },
  {
    id: "catalog",
    label: "Catalog",
    items: [{ label: "Catalog", href: "/modules/laundry/catalog", icon: DryCleaningOutlined }],
  },
  {
    id: "stock",
    label: "Stock",
    items: [{ label: "Inventory", href: "/modules/laundry/inventory", icon: Inventory2Outlined }],
  },
  {
    id: "pricing",
    label: "Pricing",
    items: [{ label: "Discounts", href: "/modules/laundry/discounts", icon: LocalOfferOutlined }],
  },
  {
    id: "finance",
    label: "Finance",
    items: [{ label: "Payments", href: "/modules/laundry/payments", icon: PaymentsOutlined }],
  },
];

export const CATALOG_HREF: Route = "/";
