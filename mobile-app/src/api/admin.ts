// Employees, activity logs, recycle bin.

import { api, toList } from "@/api/client";
import { fetchPaged, pageBody } from "@/api/common";
import { appendFile, type UploadFile } from "@/lib/upload";

/* ─────────────────────────── Employees ─────────────────────────── */

export type Employee = {
  id?: number;
  code?: string;
  firstname?: string;
  lastname?: string;
  email?: string;
  phone?: string;
  role?: string;
  image?: string;
  path?: string;
  status?: number | string;
  is_admin?: number | string | boolean;
  permissions?: string | Record<string, boolean>;
  [key: string]: any;
};

/**
 * Permission keys = the Angular route paths (AuthGuard data.module), in
 * sidebar order. An admin ticks these for each employee.
 */
export const PERMISSION_PAGES: { key: string; label: string; group: string }[] = [
  { key: "leads", label: "Leads", group: "Sales" },
  { key: "enquiry", label: "Enquiries", group: "Sales" },
  { key: "quotation", label: "Quotations", group: "Sales" },
  { key: "buy-rate-master", label: "Buy Rate Master", group: "Sales" },
  { key: "exp-contract", label: "Export Contracts", group: "Export" },
  { key: "exp-booking", label: "Export Booking", group: "Export" },
  { key: "exp-billing", label: "Export Billing", group: "Export" },
  { key: "exp-bill-of-lading", label: "Bill of Lading", group: "Export" },
  { key: "exp-airway-bill", label: "Airway Bill", group: "Export" },
  { key: "exp-shipping-bill", label: "Shipping Bill", group: "Export" },
  { key: "imp-booking", label: "Import Booking", group: "Import" },
  { key: "imp-bill-entry", label: "Bill of Entry", group: "Import" },
  { key: "imp-billing", label: "Import Billing", group: "Import" },
  { key: "companies", label: "Companies", group: "Masters" },
  { key: "port-master", label: "Port Master", group: "Masters" },
  { key: "vessel-master", label: "Vessel Master", group: "Masters" },
  { key: "export-charge-types", label: "Export Charge Types", group: "Masters" },
  { key: "quotation-charge-types", label: "Quotation Charge Types", group: "Masters" },
  { key: "dropdown-options", label: "Dropdown Options", group: "Masters" },
  { key: "accounts", label: "Accounts", group: "Admin" },
  { key: "administrator", label: "Administrator", group: "Admin" },
  { key: "logs", label: "Logs", group: "Admin" },
  { key: "employees", label: "Employees", group: "Admin" },
  { key: "recycle-bin", label: "Recycle Bin", group: "Admin" },
];

export const EMPLOYEE_STATUSES = [
  { label: "Active", value: 1 },
  { label: "Inactive", value: 0 },
];

export function fetchEmployees(page: number, limit: number, f: { name?: string; status?: number | null }) {
  return fetchPaged<Employee>("employee/list", pageBody(page, limit, f));
}

/** Active employees for filters (activity logs "Employee"). */
export async function allEmployees(): Promise<Employee[]> {
  return (await fetchEmployees(1, 1000, { status: 1 })).data;
}

export type EmployeeForm = Employee & { password?: string; confirmpassword?: string };

/**
 * employee/create | employee/update as multipart, like the web (FormData of
 * every non-null field; permissions as a JSON string; optional `image`).
 */
export function saveEmployee(e: EmployeeForm, permissions: Record<string, boolean>, image?: UploadFile | null) {
  const fd = new FormData();
  const body: Record<string, any> = { ...e, permissions: JSON.stringify(permissions) };
  delete body.path;
  delete body.image;
  Object.entries(body).forEach(([k, v]) => {
    if (v === null || v === undefined) return;
    if (typeof v === "object") return;
    fd.append(k, typeof v === "boolean" ? (v ? "1" : "0") : String(v));
  });
  if (image) appendFile(fd, "image", image);
  return api.callForm(e.id ? "employee/update" : "employee/create", fd);
}

/** DELETE employee/delete/:id */
export const deleteEmployee = (id: number) => api.del("employee/delete/", id);

export const fullName = (e?: { firstname?: string; lastname?: string; email?: string } | null) =>
  `${e?.firstname ?? ""} ${e?.lastname ?? ""}`.trim() || e?.email || "";

/* ─────────────────────────── Activity logs ─────────────────────────── */

export type LogRow = {
  id: number;
  createdAt?: string;
  employeeName?: string;
  employee?: any;
  module?: string;
  action?: string;
  description?: string;
  ip?: string;
  [key: string]: any;
};

export const LOG_MODULES = ["LEAD", "LEAD_FOLLOWUP", "LEAD_ATTACHMENT", "MASTER", "EMPLOYEE", "AUTH"];
export const LOG_ACTIONS = ["LOGIN", "VIEW", "OPEN", "SEARCH", "CREATE", "UPDATE", "DELETE", "UPLOAD"];

export function fetchLogs(
  page: number,
  limit: number,
  f: { search?: string; module?: string; action?: string; employeeId?: number | string; dateFrom?: string; dateTo?: string },
) {
  return fetchPaged<LogRow>("log/getLogs", pageBody(page, limit, f));
}

/* ─────────────────────────── Recycle bin ─────────────────────────── */

export const RECYCLE_MODULES = [
  { key: "", label: "All Modules" },
  { key: "LEAD", label: "Leads" },
  { key: "ENQUIRY", label: "Enquiries" },
  { key: "QUOTATION", label: "Quotations" },
  { key: "EXP_BOOKING", label: "Export Bookings" },
  { key: "COMPANY", label: "Companies" },
];

export type BinItem = {
  id: number;
  module: string;
  title?: string;
  subtitle?: string;
  deletedAt?: string;
  [key: string]: any;
};

export function fetchBin(page: number, limit: number, f: { module?: string; search?: string }) {
  return fetchPaged<BinItem>("recycle/getBin", pageBody(page, limit, f));
}

export const restoreItem = (module: string, id: number) => api.call("recycle/restore", { module, id });
export const purgeItem = (module: string, id: number) => api.call("recycle/purge", { module, id });
export const emptyBin = (module: string) => api.call("recycle/emptyBin", module ? { module } : {});

export { toList };
