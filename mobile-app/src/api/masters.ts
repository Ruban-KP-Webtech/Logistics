import { api } from "@/api/client";

/** master/getMasters → active dropdown options grouped by type. */
export type Masters = {
  leadSources: string[];
  cargoTypes: string[];
  serviceTypes: string[];
  templates: string[];
  followTypes: string[];
  shipmentTypes: string[];
  packageTypes: string[];
  shipmentTerms: string[];
  packageDetails: string[];
  sacCodes: string[];
  salesContacts: string[];
};

const EMPTY: Masters = {
  leadSources: [], cargoTypes: [], serviceTypes: [], templates: [], followTypes: [],
  shipmentTypes: [], packageTypes: [], shipmentTerms: [], packageDetails: [], sacCodes: [],
  salesContacts: [],
};

let cache: { at: number; value: Masters } | null = null;

/** Cached for a minute — every sales form asks for it on open. */
export async function getMasters(force = false): Promise<Masters> {
  if (!force && cache && Date.now() - cache.at < 60_000) return cache.value;
  const res = await api.call<Partial<Masters>>("master/getMasters", {});
  const value = { ...EMPTY, ...(res.data ?? {}) } as Masters;
  Object.keys(EMPTY).forEach((k) => {
    if (!Array.isArray((value as any)[k])) (value as any)[k] = [];
  });
  cache = { at: Date.now(), value };
  return value;
}

/** master/addMaster { type, name } — the "+" beside a dropdown. */
export async function addMaster(type: string, name: string) {
  const res = await api.call("master/addMaster", { type, name: name.trim() });
  cache = null;
  return res;
}

/** Master type keys used by addMaster for each dropdown. */
export const MASTER_TYPE = {
  leadSource: "LEAD_SOURCE",
  cargoType: "CARGO_TYPE",
  serviceType: "SERVICE_TYPE",
  template: "TEMPLATE",
  followType: "FOLLOW_TYPE",
  shipmentType: "SHIPMENT_TYPE",
  packageType: "PACKAGE_TYPE",
  shipmentTerm: "SHIPMENT_TERM",
  packageDetails: "PACKAGE_DETAILS",
} as const;

/* ── Fixed option lists copied from the Angular components ─────────────── */

export const SHIPMENT_TYPES = [
  "EXP_SEA_FCL", "EXP_SEA_LCL", "EXP_AIR",
  "IMP_SEA_FCL", "IMP_SEA_LCL", "IMP_AIR",
  "EXP_OTHERS", "IMP_OTHERS", "IMP_EXBOND", "IMP_BREAKBULK",
  "CROSSCOUNTRY_EXP_FCL", "CROSSCOUNTRY_EXP_LCL", "CROSSCOUNTRY_EXP_AIR",
  "CROSSCOUNTRY_IMP_FCL", "CROSSCOUNTRY_IMP_LCL", "CROSSCOUNTRY_IMP_AIR",
];
export const CONTAINER_TYPES = [
  "20 GP", "40 GP", "20 HC", "40 HC", "20 FR", "40 FR", "20 OT", "40 OT",
  "20 REF", "40 REF", "45 FT", "20 TK", "40 TK", "FLEXI TANK", "ISO TANK", "20 HD",
];
export const APPLICABLE_TO = ["Freight Forwarder", "Customs Clearance Agent", "Handling Agent", "Liner Agent"];
export const WT_UNITS = ["KGS", "LBS", "TON"];
export const CURRENCIES = ["INR", "USD", "EUR", "GBP", "AED"];
export const PROSPECTS = ["HOT", "WARM", "COLD"];
export const DOMESTIC_OVERSEAS = ["DOMESTIC", "OVERSEAS"];
export const CUSTOMER_TYPES = [
  { label: "Existing Company", value: "EXISTING_COMPANY" },
  { label: "New Company", value: "NEW_COMPANY" },
];
export const CATEGORY_TYPES = ["ORIGIN CHARGES", "FREIGHT CHARGES", "DESTINATION CHARGES", "OTHER CHARGES"];
export const VERSION_STATUSES = ["DRAFT", "SENT", "FINALIZED", "APPROVED", "REJECTED"];
export const STACKABLE_OPTIONS = ["STACKABLE", "NON STACKABLE"];
export const STUFFING_TYPES = ["FACTORY", "DOCK / CFS"];

/** services/units/unit-options.ts */
export const UNIT_OPTIONS = [
  "CONTAINER", "CBM", "CUBIC METER", "KGS", "Shipment", "BL",
  "Pieces", "No's", "Pallet", "Carton", "Bale", "Drum",
  "Gross", "Gross yards", "Tablets", "Tubes", "US Gallons",
];

/** "EXP_SEA_FCL" → "EXP SEA FCL" */
export const typeLabel = (v?: string | null) => `${v ?? ""}`.split("_").join(" ");

/** string[] → SelectField options */
export const opts = (list: readonly string[]) => list.map((v) => ({ label: typeLabel(v), value: v }));
