import { api } from "@/api/client";
import { fetchPaged } from "@/api/common";

/** components/company-form COMPANY_TYPES */
export const COMPANY_TYPES: { key: string; label: string }[] = [
  { key: "SHIPPER", label: "Shipper" },
  { key: "CONSIGNEE", label: "Consignee" },
  { key: "FORWARDER", label: "Forwarder" },
  { key: "CHA", label: "Custom House Agent" },
  { key: "TRANSPORTER", label: "Transporter" },
  { key: "LINER", label: "Liner" },
  { key: "COLOADER", label: "Coloader" },
  { key: "NOTIFY_PARTY", label: "Notify Party" },
  { key: "OVERSEAS_AGENT", label: "Overseas Agent" },
  { key: "CFS", label: "Container Freight Station" },
];

export const companyTypeLabel = (k: string) => COMPANY_TYPES.find((t) => t.key === k)?.label ?? k;

export type Branch = {
  id?: number | null;
  city: string;
  state: string;
  country: string;
  pincode: string;
  address: string;
  gstin: string;
  vatNo: string;
  contactPerson: string;
  phone: string;
  email: string;
  isDefault: boolean;
  [key: string]: any;
};

export type Company = {
  id?: number | null;
  companyName: string;
  companyCode: string;
  companyTypes: string[];
  companyCategory: "DOMESTIC" | "OVERSEAS";
  panNo: string;
  website: string;
  remarks: string;
  isActive: boolean;
  branches: Branch[];
  [key: string]: any;
};

export function blankBranch(isDefault = false, overseas = false): Branch {
  return {
    id: null, city: "", state: "", country: overseas ? "" : "INDIA", pincode: "", address: "",
    gstin: "", vatNo: "", contactPerson: "", phone: "", email: "", isDefault,
  };
}

export function blankCompany(type?: string): Company {
  return {
    id: null, companyName: "", companyCode: "", companyTypes: type ? [type] : [],
    companyCategory: "DOMESTIC", panNo: "", website: "", remarks: "", isActive: true,
    branches: [blankBranch(true)],
  };
}

export const defaultBranch = (c?: Company | null): Partial<Branch> =>
  c?.branches?.find((b) => b.isDefault) ?? c?.branches?.[0] ?? {};

export function getCompanies(body: {
  search?: string;
  type?: string;
  includeInactive?: boolean;
  limit?: number;
  offset?: number;
} = {}) {
  return fetchPaged<Company>("company/getCompanies", body);
}

/** Every company (pickers). Cached for a minute. */
let cache: { at: number; list: Company[] } | null = null;
export async function getAllCompanies(force = false): Promise<Company[]> {
  if (!force && cache && Date.now() - cache.at < 60_000) return cache.list;
  const res = await getCompanies({});
  cache = { at: Date.now(), list: res.data };
  return res.data;
}

export function saveCompany(c: Company) {
  cache = null;
  return api.call<Company>(c.id ? "company/update" : "company/create", c);
}

export function deleteCompany(id: number) {
  cache = null;
  return api.call("company/delete", { id });
}

/** company-form validate() */
export function validateCompany(c: Company): string {
  if (!`${c.companyName || ""}`.trim()) return "Company Name is required";
  if (!c.companyTypes.length) return "Tick at least one Company Type";
  if (!c.branches.length) return "Add at least one branch (city)";
  const overseas = c.companyCategory === "OVERSEAS";
  const seen = new Set<string>();
  for (const [i, b] of c.branches.entries()) {
    const city = `${b.city || ""}`.trim().toUpperCase();
    if (!city) return `Branch ${i + 1}: City is required`;
    if (seen.has(city)) return `City '${city}' is added twice — one branch per city`;
    seen.add(city);
    if (overseas && `${b.country || ""}`.trim().toUpperCase() === "INDIA")
      return `${city}: an overseas company's branch can't be in INDIA — choose Domestic`;
    if (!overseas && b.gstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(b.gstin))
      return `${city}: GSTIN is not valid (15 characters, e.g. 33ABCDE1234F1Z5)`;
    if (b.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email)) return `${city}: email is not valid`;
  }
  return "";
}
