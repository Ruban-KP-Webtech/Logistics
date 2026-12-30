// Export module: contracts, bookings, bills, bills of lading, plus the
// vessel / port / charge-type lookups they use.

import { api, toList } from "@/api/client";
import { fetchPaged, pageBody } from "@/api/common";
import { appendFile, type UploadFile } from "@/lib/upload";

/* ─────────────────────────── Lookups ─────────────────────────── */

export type Port = {
  id: number;
  locode?: string;
  name?: string;
  country?: string;
  countryName?: string;
  functions?: string;
  label: string;
  [key: string]: any;
};

/** port/search { q, mode: 'sea' | 'air' | '', limit } — UN/LOCODE lookup. */
export async function searchPorts(q: string, mode: "sea" | "air" | "" = "", limit = 25): Promise<Port[]> {
  const res = await api.call("port/search", { q, mode, limit });
  return toList<Port>(res.data);
}

/** port/used — most-used ports come first next time. Fire and forget. */
export function markPortUsed(id: number) {
  api.post("port/used", { id }).catch(() => {});
}

/** "EXP_AIR" → airports; any sea shipment → sea ports. */
export function portModeFor(shipmentType?: string | null): "sea" | "air" | "" {
  const s = `${shipmentType ?? ""}`.toUpperCase();
  if (s.includes("AIR")) return "air";
  if (s.includes("SEA") || s.includes("FCL") || s.includes("LCL")) return "sea";
  return "";
}

export type Vessel = { id: number; vesselCode?: string; vesselName: string; vesselImo?: string; liner?: string };

export async function getVessels(): Promise<Vessel[]> {
  return toList<Vessel>((await api.call("vessel/getVessels", {})).data);
}

/** Quotation charge types (chargeType/*). */
export type ChargeType = {
  id: number;
  chargeName: string;
  chargeDescription?: string;
  chargeCode?: string;
  currency?: string;
  defaultRate?: number | string;
  gstApplicable?: boolean | number;
  gstPercent?: number | string;
  [key: string]: any;
};

export async function getChargeTypes(): Promise<ChargeType[]> {
  return toList<ChargeType>((await api.call("chargeType/getChargeTypes", {})).data);
}

/** Export charge types (expChargeType/*) — the booking Rate tab's list. */
export async function getExpChargeTypes(): Promise<ChargeType[]> {
  return toList<ChargeType>((await api.call("expChargeType/getChargeTypes", {})).data);
}

/* ─────────────────────────── Contracts ─────────────────────────── */

export type ContractLine = {
  categoryType: string;
  chargeTypeId: number | string;
  chargeType: string;
  chargeDescription: string;
  unit: string;
  containerType: string;
  currency: string;
  buyingRate: number;
  sellingRate: number;
  gst: boolean;
  gstPer: number;
  remarks: string;
  [key: string]: any;
};

export type Contract = {
  id?: number;
  contractNo?: string;
  contractName?: string;
  company?: string;
  shipmentType?: string;
  originPort?: string;
  destinationPort?: string;
  liner?: string;
  validFrom?: string;
  validTo?: string;
  remarks?: string;
  lines: ContractLine[];
  createdBy?: string;
  [key: string]: any;
};

export const VALIDITY_FILTERS = [
  { label: "All", value: "" },
  { label: "Active", value: "ACTIVE" },
  { label: "Upcoming", value: "UPCOMING" },
  { label: "Expired", value: "EXPIRED" },
];

export async function getContracts(filter: { search?: string; validity?: string; shipmentType?: string }) {
  const res = await api.call("expContract/getContracts", filter);
  return { rows: toList<Contract>(res.data).map((c) => ({ ...c, lines: toList<ContractLine>(c.lines) })), today: String(res.today ?? "") };
}

export function blankContractLine(): ContractLine {
  return {
    categoryType: "", chargeTypeId: "", chargeType: "", chargeDescription: "", unit: "CONTAINER",
    containerType: "", currency: "INR", buyingRate: 0, sellingRate: 0, gst: true, gstPer: 18, remarks: "",
  };
}

/** exp-contract save() validation */
export function validateContract(e: Contract): string {
  if (!e.validFrom || !e.validTo) return "Valid From and Valid To are required";
  if (e.validTo < e.validFrom) return "Valid To must be on or after Valid From";
  const lines = (e.lines || []).filter((l) => l.chargeType || l.chargeDescription);
  if (!lines.length) return "Add at least one rate line";
  const bad = lines.findIndex((l) => !l.chargeType);
  if (bad >= 0) return `Line ${bad + 1}: select a Charge Type`;
  return "";
}

export function saveContract(e: Contract) {
  const lines = (e.lines || []).filter((l) => l.chargeType || l.chargeDescription);
  return api.call(e.id ? "expContract/update" : "expContract/create", { ...e, lines });
}

export const deleteContract = (id: number) => api.call("expContract/delete", { id });

/* ─────────────────────────── Bookings ─────────────────────────── */

export const BOOKING_STATUSES = ["DRAFT", "CONFIRMED", "CLOSED", "CANCELLED"];

/** The array "tabs" a booking carries. Kept intact on save. */
export const BOOKING_ARRAYS = [
  "invoices", "shippingBills", "containers", "packageLines", "transports", "transShipments",
  "internalDocs", "customerDocs", "purchaseBills", "vouchers", "invoiceMandatoryTypes",
] as const;

export type Booking = {
  id?: number;
  bookingNo?: string;
  bookingRef?: string;
  bookingDate?: string;
  bookingStatus?: string;
  shipmentType?: string;
  bookingParty?: string;
  shipper?: string;
  consignee?: string;
  originPort?: string;
  destinationPort?: string;
  invoiceNo?: string;
  status?: number;
  containers?: any[];
  invoices?: any[];
  shippingBills?: any[];
  chargeSets?: Record<string, Record<string, any[]>>;
  [key: string]: any;
};

export type BookingFilters = {
  bookingNo?: string;
  bookingRef?: string;
  invoiceNo?: string;
  cntrNo?: string;
  shipmentType?: string;
  sbNo?: string;
  hblHawbNo?: string;
  mblMawbNo?: string;
  dateFrom?: string;
  dateTo?: string;
  status?: number | null;
};

export function fetchBookings(page: number, limit: number, f: BookingFilters) {
  return fetchPaged<Booking>("expBooking/getBookings", pageBody(page, limit, { ...f, status: f.status ?? "null" }));
}

export async function getBooking(id: number): Promise<Booking> {
  const res = await api.call<Booking>("expBooking/getBooking", { id });
  if (!res.data) throw new Error("Booking not found");
  return normalizeBooking(res.data);
}

/** applyBooking(): every array tab as an array, charge sets filled in. */
export function normalizeBooking(data: any): Booking {
  const b: Booking = { ...data, bookingStatus: data.bookingStatus || "DRAFT" };
  BOOKING_ARRAYS.forEach((k) => {
    b[k] = toList(data[k]);
  });
  if (!b.invoiceMandatoryTypes?.length && data.invoiceMandatoryType) b.invoiceMandatoryTypes = [data.invoiceMandatoryType];
  const sets: Record<string, Record<string, any[]>> = {};
  ["FFR", "CHA"].forEach((p) => {
    sets[p] = {};
    ["SELLING", "PURCHASE", "PROVISIONAL"].forEach((t) => {
      sets[p][t] = toList(data.chargeSets?.[p]?.[t]);
    });
  });
  b.chargeSets = sets;
  return b;
}

export function blankBooking(): Booking {
  const b = normalizeBooking({
    bookingStatus: "DRAFT", chaCompleted: false, forwarderInternal: true, chaInternal: true, morePartys: false,
    icd: false, wtUnit: "KGS", freightPaymentMode: "PREPAID", consolMode: "CY/CY", isConsol: false, dgCargo: false,
    lengthHeightUnit: "CM", areaUnit: "SQMT", status: 1,
  });
  return b;
}

/** upsertBooking() validation */
export function validateBooking(v: Booking): string {
  if (!`${v.bookingParty ?? ""}`.trim()) return "Booking Party is required";
  if (!`${v.originPort ?? ""}`.trim()) return "Origin Port is required";
  if (!`${v.destinationPort ?? ""}`.trim()) return "Destination Port is required";
  if (!`${v.shipper ?? ""}`.trim()) return "Shipper is required";
  if (!`${v.consignee ?? ""}`.trim()) return "Consignee is required";
  if (!v.wtUnit) return "WT Unit is required";
  return "";
}

/** Same payload the web posts: the flat fields plus every array tab and charge set. */
export function saveBooking(b: Booking) {
  const payload: any = { ...b };
  payload.sellingCharges = b.chargeSets?.FFR?.SELLING ?? [];
  payload.purchaseCharges = b.chargeSets?.FFR?.PURCHASE ?? [];
  return api.call<Booking>(b.id ? "expBooking/update" : "expBooking/create", payload);
}

export const deleteBookings = (ids: number[]) => api.call("expBooking/bulkUpdate", { ids, status: 2 });

export async function getBookingHistory(id: number) {
  return toList<any>((await api.call("expBooking/getHistory", { id })).data);
}

export function uploadBookingFile(bookingId: number | undefined, file: UploadFile, category: string) {
  const fd = new FormData();
  appendFile(fd, "file", file);
  fd.append("category", category);
  if (bookingId) fd.append("bookingId", String(bookingId));
  return api.callForm("expBooking/uploadFile", fd);
}

/** Create Bill: one selling bill, payable by shipper ('S'). */
export const newBillFromBooking = (bookingId: number) =>
  api.call("expBill/newFromBooking", { bookingId, payableBy: "S" });

/** Purchase bills from the Rate tab; dryRun lists what would be created. */
export const purchaseBillsFromBooking = (bookingId: number, dryRun = false) =>
  api.call("expBill/createFromBooking", { bookingId, kind: "PURCHASE", ...(dryRun ? { dryRun: true } : {}) });

export const blFromBooking = (bookingId: number) => api.call("expBl/createFromBooking", { bookingId });

/** History tabs: who opened / previewed / printed a record. Fire and forget. */
export function logView(module: "EXP_BOOKING" | "EXP_BILL" | "EXP_BL", recordId: number, action: string, note?: string) {
  api.post("log/view", { module, recordId, action, note }).catch(() => {});
}

/* ─────────────────────────── Bills ─────────────────────────── */

export const BILL_STATUSES = [
  { key: "DRAFT_BILL", label: "Draft" },
  { key: "FINAL_BILL", label: "Final" },
  { key: "PRINTED_BILL", label: "Printed" },
  { key: "CANCELLED", label: "Cancelled" },
];

export const BILL_TYPES = [
  "Tax Invoice", "Bill of Supply", "SEZ Invoice", "Purchase Bill", "TRANSPORT CHARGES", "FREIGHT CHARGES",
  "CFS CHARGES", "CUSTOMS CHARGES", "LINER CHARGES", "DOCUMENTATION CHARGES", "OTHER CHARGES",
];

export const BILL_ROUNDING = ["NONE", "ROUND OFF", "ROUND UP", "ROUND DOWN", "HALF EVEN"];

export type BillItem = {
  chargeType: string;
  noOfUnits: number | string;
  ratePerUnit: number | string;
  unit?: string;
  currency: string;
  exchangeRate: number | string;
  taxPct: number | string;
  remarks?: string;
  source?: string;
  payableBy?: string;
  netLc?: number;
  taxLc?: number;
  grossLc?: number;
  netFc?: number;
  taxFc?: number;
  grossFc?: number;
  [key: string]: any;
};

export type Bill = {
  id: number;
  billNo?: string;
  billDate?: string;
  billStatus?: string;
  billKind?: "SELLING" | "PURCHASE" | string;
  billType?: string;
  billToName?: string;
  billFromName?: string;
  bookingNo?: string;
  bookingDate?: string;
  shipmentType?: string;
  netAmount?: number;
  gstAmount?: number;
  totalAmount?: number;
  amountInWords?: string;
  items: BillItem[];
  printInfo?: any;
  [key: string]: any;
};

export type BillFilters = {
  billNo?: string;
  bookingNo?: string;
  billKind?: string;
  billType?: string;
  billToName?: string;
  billStatus?: string[];
  billFrom?: string;
  billTo?: string;
};

export function fetchBills(page: number, limit: number, f: BillFilters) {
  return fetchPaged<Bill>("expBill/getBills", pageBody(page, limit, { orderBy: "id", sortingOrder: "DESC", ...f }));
}

export async function getBill(id: number): Promise<Bill> {
  const res = await api.call<Bill>("expBill/getBill", { id });
  if (!res.data) throw new Error("Bill not found");
  return { ...res.data, items: toList<BillItem>(res.data.items).map((i) => ({ ...i })) };
}

/** payload(): items reduced to the fields the server reads. */
export function saveBill(b: Bill) {
  const items = (b.items || []).map(({ chargeType, noOfUnits, ratePerUnit, unit, currency, exchangeRate, taxPct, remarks, source, payableBy }) =>
    ({ chargeType, noOfUnits, ratePerUnit, unit, currency, exchangeRate, taxPct, remarks, source, payableBy }));
  return api.call<Bill>("expBill/update", { ...b, items });
}

export const finalizeBill = (id: number) => api.call<Bill>("expBill/finalize", { id });
export const cancelBill = (id: number, reason: string) => api.call<Bill>("expBill/cancel", { id, reason });
export const deleteBill = (id: number) => api.call("expBill/delete", { id });
export const markBillPrinted = (id: number) => api.call<Bill>("expBill/markPrinted", { id });

export async function getBillHistory(id: number) {
  return toList<any>((await api.call("expBill/getHistory", { id })).data);
}

/** save() validation */
export function validateBill(b: Bill): string {
  if (!b.items.length) return "Add at least one bill line";
  if (b.items.some((i) => !`${i.chargeType || ""}`.trim())) return "Every line needs a Charge Type";
  if (b.billKind === "SELLING" && !`${b.billToName || ""}`.trim()) return "Bill To is required";
  if (b.billKind !== "SELLING" && !`${b.billFromName || ""}`.trim()) return "Vendor is required";
  return "";
}

/* ─────────────────────────── Bills of Lading ─────────────────────────── */

export const BL_STATUSES = [
  { key: "DRAFT_BL", label: "Draft" },
  { key: "CONFIRMED_BL", label: "Confirmed" },
];
export const BL_TYPES = ["HOUSE", "MASTER"];
export const BL_FORMATS = [
  { value: "EXPRESS", label: "EXPRESS_Format" },
  { value: "DRAFT", label: "DRAFT_BL" },
  { value: "ORIGINAL", label: "ORIGINAL" },
  { value: "MBL_EXP", label: "MBL EXP" },
  { value: "MBL_ORG", label: "MBL ORG" },
  { value: "AMS_CHECKLIST", label: "AMS_CHECKLIST" },
  { value: "ACI_FILLING", label: "ACI_FILLING" },
];
export const RELEASE_TYPES = ["ORIGINAL RELEASE", "TELEX RELEASE", "SEAWAY BILL", "EXPRESS RELEASE"];
export const FREIGHT_PAYABLE_AT = ["ORIGIN", "DESTINATION"];
export const BL_PACKAGE_TYPES = ["PACKAGES", "PALLETS", "CARTONS", "BOXES", "BAGS", "CRATES", "CASES", "DRUMS", "BUNDLES", "ROLLS", "PIECES", "BALES", "COILS"];
export const BL_PARTIES = [
  { key: "shipper", label: "Shipper" },
  { key: "consignee", label: "Consignee" },
  { key: "notify1", label: "Notify Party 1" },
  { key: "notify2", label: "Notify Party 2" },
  { key: "forwarder", label: "Forwarder" },
  { key: "overseasAgent", label: "Overseas Agent" },
] as const;
/** exp-bill-landing TEXT_LIMIT */
export const BL_TEXT_LIMIT = 4000;

export type BlParty = { name?: string; printName?: string; address?: string };

export type Bl = {
  id: number;
  blNo?: string;
  blType?: string;
  blStatus?: string;
  dateOfIssue?: string;
  bookingNo?: string;
  shipmentType?: string;
  vessel?: string;
  voyageNo?: string;
  portOfLoading?: string;
  portOfDischarge?: string;
  parties: Record<string, BlParty>;
  containers?: any[];
  otherCharges?: { chargeDesc: string; amount: number | string }[];
  description?: string;
  marksAndNos?: string;
  [key: string]: any;
};

export type BlFilters = {
  blNo?: string;
  bookingNo?: string;
  shipper?: string;
  consignee?: string;
  vessel?: string;
  blType?: string;
  blStatus?: string[];
};

export function fetchBls(page: number, limit: number, f: BlFilters) {
  return fetchPaged<Bl>("expBl/getBls", pageBody(page, limit, { orderBy: "id", sortingOrder: "DESC", ...f }));
}

export function normalizeBl(data: any): Bl {
  let parties = data.parties;
  if (typeof parties === "string") {
    try { parties = JSON.parse(parties); } catch { parties = {}; }
  }
  return {
    ...data,
    parties: parties ?? {},
    containers: toList(data.containers),
    otherCharges: toList(data.otherCharges),
  };
}

export async function getBl(id: number): Promise<Bl> {
  const res = await api.call("expBl/getBl", { id });
  if (!res.data) throw new Error("BL not found");
  return normalizeBl(res.data);
}

export function validateBl(b: Bl): string {
  if (`${b.description ?? ""}`.length > BL_TEXT_LIMIT) return `Description is over ${BL_TEXT_LIMIT} characters — move the rest to the Annexure`;
  if (`${b.marksAndNos ?? ""}`.length > BL_TEXT_LIMIT) return `Marks & Nos is over ${BL_TEXT_LIMIT} characters`;
  return "";
}

export function saveBl(b: Bl) {
  const payload = { ...b, otherCharges: (b.otherCharges || []).map(({ chargeDesc, amount }) => ({ chargeDesc, amount })) };
  return api.call("expBl/update", payload);
}

export const confirmBl = (id: number) => api.call("expBl/confirm", { id });
export const revertBl = (id: number, reason: string) => api.call("expBl/revertToDraft", { id, reason });
export const refreshBlFromBooking = (id: number) => api.call("expBl/refreshFromBooking", { id });
export const deleteBl = (id: number) => api.call("expBl/delete", { id });

export async function getBlHistory(id: number) {
  return toList<any>((await api.call("expBl/getHistory", { id })).data);
}
