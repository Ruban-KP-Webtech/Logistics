import type { Ionicons } from "@expo/vector-icons";
import type { ComponentProps } from "react";

type IconName = ComponentProps<typeof Ionicons>["name"];

export type MenuItem = {
  /** Route under /more */
  href: string;
  label: string;
  /** AuthGuard data.module; null = always visible */
  permission: string | null;
  icon: IconName;
  group: string;
};

/**
 * Mirrors layouts/sidebar/sidebar.component.html, same order, minus the
 * pages that are bottom tabs (Dashboard, Leads, Enquiry, Quotation) and the
 * "Coming Soon" placeholders (Airway Bill, Shipping Bill, Import ×3,
 * Accounts, Administrator).
 */
export const MENU: MenuItem[] = [
  { href: "/more/buy-rates", label: "Buy Rate Master", permission: "buy-rate-master", icon: "pricetags-outline", group: "Sales" },

  { href: "/more/contracts", label: "Export Contracts", permission: "exp-contract", icon: "document-lock-outline", group: "Export" },
  { href: "/more/bookings", label: "Export Booking", permission: "exp-booking", icon: "boat-outline", group: "Export" },
  { href: "/more/bills", label: "Export Billing", permission: "exp-billing", icon: "cash-outline", group: "Export" },
  { href: "/more/bls", label: "Bill of Lading", permission: "exp-bill-of-lading", icon: "document-text-outline", group: "Export" },

  { href: "/more/companies", label: "Companies", permission: "companies", icon: "business-outline", group: "Masters" },
  { href: "/more/masters/ports", label: "Port Master", permission: "port-master", icon: "location-outline", group: "Masters" },
  { href: "/more/masters/vessels", label: "Vessel Master", permission: "vessel-master", icon: "boat-outline", group: "Masters" },
  { href: "/more/masters/export-charge-types", label: "Export Charge Types", permission: "export-charge-types", icon: "list-outline", group: "Masters" },
  { href: "/more/masters/quotation-charge-types", label: "Quotation Charge Types", permission: "quotation-charge-types", icon: "list-circle-outline", group: "Masters" },
  { href: "/more/masters/dropdown-options", label: "Dropdown Options", permission: "dropdown-options", icon: "options-outline", group: "Masters" },

  { href: "/more/logs", label: "Logs", permission: "logs", icon: "time-outline", group: "Admin" },
  { href: "/more/employees", label: "Employees", permission: "employees", icon: "id-card-outline", group: "Admin" },
  { href: "/more/recycle-bin", label: "Recycle Bin", permission: "recycle-bin", icon: "trash-outline", group: "Admin" },

  { href: "/more/profile", label: "My Profile", permission: null, icon: "person-circle-outline", group: "Account" },
];

export function visibleMenu(can: (module: string) => boolean): MenuItem[] {
  return MENU.filter((item) => item.permission === null || can(item.permission));
}
