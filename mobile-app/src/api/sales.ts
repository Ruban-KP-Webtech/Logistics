// Leads → Enquiries → Quotations (pages/sales-module).

import { api, toList } from "@/api/client";
import { fetchPaged, pageBody, subRecordApi } from "@/api/common";
import { appendFile, type UploadFile } from "@/lib/upload";

/* ─────────────────────────── Leads ─────────────────────────── */

export type LeadContact = {
  name: string;
  designation: string;
  countryCode: string;
  phone: string;
  email: string;
  teamsId: string;
  keyPerson: boolean;
};

export type Lead = {
  id?: number;
  companyName?: string;
  salesContact?: string;
  domesticOverseas?: string;
  serviceType?: string[] | string;
  applicableTo?: string[] | string;
  companyProfile?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  pinCode?: string;
  website?: string;
  prospect?: string;
  leadSource?: string;
  cargoType?: string;
  nextFollowupDate?: string;
  path?: string;
  businessCard?: string;
  status?: number;
  contacts?: LeadContact[] | string;
  createdAt?: string;
  [key: string]: any;
};

/** Lead status values from leads.component.html (list filter + badge). */
export const LEAD_STATUSES = [
  { label: "Open", value: 1 },
  { label: "Closed", value: 0 },
  { label: "Enq_Converted", value: 3 },
];

/** The lead form's Status select only offers Open / Closed. */
export const LEAD_FORM_STATUSES = [
  { label: "Open", value: 1 },
  { label: "Closed", value: 0 },
];

export type LeadFilters = {
  companyName?: string;
  salesContact?: string;
  domesticOverseas?: string;
  country?: string;
  prospect?: string;
  leadSource?: string;
  cargoType?: string;
  serviceType?: string;
  template?: string;
  dateFrom?: string;
  dateTo?: string;
  status?: number | null;
};

/** loadLeads(): status is sent only when chosen; rows other than 0 / 1 / 3 are dropped. */
export async function fetchLeads(page: number, limit: number, f: LeadFilters) {
  const { status, ...rest } = f;
  const body = pageBody(page, limit, rest);
  if (status !== null && status !== undefined) body.status = Number(status);
  const res = await fetchPaged<Lead>("lead/getLeads", body);
  return { ...res, data: res.data.filter((x) => [0, 1, 3].includes(Number(x.status))) };
}

export function saveLead(l: Lead, contacts: LeadContact[]) {
  return api.call<Lead>(l.id ? "lead/update" : "lead/create", { ...l, contacts });
}

/** Row delete: lead/update { id, status: 2 } → Recycle Bin. */
export const deleteLead = (id: number) => api.call("lead/update", { id, status: 2 });

/** "Delete Selected": lead/bulkUpdate { ids, status: 2 }. */
export const deleteLeads = (ids: number[]) => api.call("lead/bulkUpdate", { ids, status: 2 });

export const convertLeadToEnquiry = (leadId: number) => api.call("lead/convertToEnquiry", { leadId });

export function uploadLeadBusinessCard(leadId: number, file: UploadFile) {
  const fd = new FormData();
  fd.append("leadId", String(leadId));
  appendFile(fd, "businessCard", file);
  return api.callForm("lead/uploadBusinessCard", fd);
}

export const leadSub = subRecordApi("lead", "leadId");

export const blankContact = (keyPerson = false): LeadContact => ({
  name: "", designation: "", countryCode: "+91", phone: "", email: "", teamsId: "", keyPerson,
});

/** Multi-select fields arrive as an array or JSON text. */
export function asArray(v: unknown): string[] {
  if (Array.isArray(v)) return v as string[];
  if (typeof v === "string" && v.trim()) {
    try {
      const x = JSON.parse(v);
      return Array.isArray(x) ? x : [v];
    } catch {
      return [v];
    }
  }
  return [];
}

/* ─────────────────────────── Enquiries ─────────────────────────── */

export type ContainerRow = { containerType: string; noOfContainer: number | string };

export type Enquiry = {
  id?: number;
  customerType?: string;
  company?: string;
  branch?: string;
  contactName?: string;
  designation?: string;
  phone?: string;
  landline?: string;
  email?: string;
  address?: string;
  enquiryNo?: string;
  enquiryDate?: string;
  responseCutoffDate?: string;
  applicableTo?: string[] | string;
  enquiryProspect?: string;
  salesContact?: string;
  quotationSent?: string;
  template?: string;
  shipmentType?: string;
  placeOfReceipt?: string;
  originPort?: string;
  destinationPort?: string;
  placeOfDelivery?: string;
  noOfContainer?: string;
  packageDetails?: string;
  cargoType?: string;
  dgCargo?: boolean;
  noOfPackages?: string;
  packageType?: string;
  shipmentTerm?: string;
  wtUnit?: string;
  netWt?: string;
  grossWt?: string;
  chargeWt?: string;
  invoiceValue?: string;
  invoiceCurrency?: string;
  pickupLocation?: string;
  deliveryLocation?: string;
  description?: string;
  remarks?: string;
  businessCard?: string;
  path?: string;
  status?: number;
  nextFollowupDate?: string;
  containers?: ContainerRow[] | string;
  createdAt?: string;
  [key: string]: any;
};

export const ENQUIRY_STATUSES = [
  { label: "Open", value: 1 },
  { label: "Closed", value: 0 },
  { label: "Quote Converted", value: 3 },
];

export type EnquiryFilters = {
  enquiryNo?: string;
  company?: string;
  contactName?: string;
  originPort?: string;
  destinationPort?: string;
  shipmentType?: string;
  enquiryProspect?: string;
  quotationSent?: string;
  dateFrom?: string;
  dateTo?: string;
  status?: number | null;
};

export function fetchEnquiries(page: number, limit: number, f: EnquiryFilters) {
  return fetchPaged<Enquiry>("enquiry/getEnquiries", pageBody(page, limit, { ...f, status: f.status ?? "null" }));
}

export function saveEnquiry(e: Enquiry, containers: ContainerRow[]) {
  return api.call<Enquiry>(e.id ? "enquiry/update" : "enquiry/create", { ...e, containers });
}

export const deleteEnquiries = (ids: number[]) => api.call("enquiry/bulkUpdate", { ids, status: 2 });

export const convertEnquiryToQuotation = (enquiryId: number) =>
  api.call("quotation/convertFromEnquiry", { enquiryId });

export function uploadEnquiryBusinessCard(enquiryId: number, file: UploadFile) {
  const fd = new FormData();
  fd.append("enquiryId", String(enquiryId));
  appendFile(fd, "businessCard", file);
  return api.callForm("enquiry/uploadBusinessCard", fd);
}

/** get-lead: the lead an enquiry came from. */
export const getLeadForEnquiry = (body: any) => api.call("get-lead", body);

export const enquirySub = subRecordApi("enquiry", "enquiryId");

/* ─────────────────────────── Quotations ─────────────────────────── */

export type Quotation = {
  id?: number;
  enquiryId?: number | string;
  customerType?: string;
  company?: string;
  branch?: string;
  contactName?: string;
  email?: string;
  designation?: string;
  mobile?: string;
  landline?: string;
  address?: string;
  quotationNo?: string;
  quotationDate?: string;
  quotationRef?: string;
  applicableTo?: string[] | string;
  quotationType?: string;
  salesContact?: string;
  pricingExecutive?: string;
  template?: string;
  status?: number;
  shipmentType?: string;
  shipmentTerm?: string;
  originPort?: string;
  destinationPort?: string;
  containers?: ContainerRow[] | string;
  [key: string]: any;
};

export const QUOTATION_STATUSES = [
  { label: "Open", value: 1 },
  { label: "Closed", value: 0 },
];

export type QuotationFilters = {
  quotationNo?: string;
  quotationRef?: string;
  company?: string;
  quotationType?: string;
  customerType?: string;
  contactName?: string;
  shipmentType?: string;
  shipmentTerm?: string;
  dateFrom?: string;
  dateTo?: string;
  status?: number | null;
};

export function fetchQuotations(page: number, limit: number, f: QuotationFilters) {
  return fetchPaged<Quotation>("quotation/getQuotations", pageBody(page, limit, { ...f, status: f.status ?? "null" }));
}

export function saveQuotation(q: Quotation, containers: ContainerRow[]) {
  return api.call<Quotation>(q.id ? "quotation/update" : "quotation/create", { ...q, containers });
}

/** quotation.component cloneQuotation(): create with the same data, no id / number. */
export function cloneQuotation(q: Quotation) {
  const raw: any = { ...q, containers: toList(q.containers) };
  delete raw.id;
  delete raw.quotationNo;
  return api.call<Quotation>("quotation/create", raw);
}

export const deleteQuotations = (ids: number[]) => api.call("quotation/bulkUpdate", { ids, status: 2 });

/** Row delete: quotation/update { id, status: 2 } → Recycle Bin. */
export const deleteQuotation = (id: number) => api.call("quotation/update", { id, status: 2 });

/** get-enquiry: the enquiry a quotation came from. */
export const getEnquiryForQuotation = (body: any) => api.call("get-enquiry", body);

export const quotationSub = subRecordApi("quotation", "quotationId");

/* ── Versions (priced charge lines) ── */

export type ChargeLine = {
  chargeTypeId?: number | string;
  categoryType?: string;
  chargeType?: string;
  chargeDescription?: string;
  unit?: string;
  containerType?: string;
  currency?: string;
  buyingRate: number;
  sellingRate: number;
  noOfUnits: number;
  exRate: number;
  buyingAmount: number;
  sellingAmount: number;
  pl: number;
  atActuals?: boolean;
  ifApplicable?: boolean;
  gst?: boolean;
  gstPer?: number;
  cess1?: number;
  cess2?: number;
  gstAmount: number;
  remarks?: string;
  containerSplit?: any[];
  contractId?: number;
  contractNo?: string;
  [key: string]: any;
};

export type QuotationVersion = {
  id?: number;
  quotationId?: number;
  versionNo?: string | number;
  versionDate?: string;
  validityDays?: string | number;
  validityDate?: string;
  versionStatus?: string;
  remark?: string;
  approvedBy?: string;
  printFormat?: string;
  roundingMode?: string;
  netTotal?: number;
  gstTotal?: number;
  grossTotal?: number;
  amountInWords?: string;
  createdBy?: string;
  charges: ChargeLine[];
  [key: string]: any;
};

export async function getVersions(quotationId: number): Promise<QuotationVersion[]> {
  const res = await api.call("quotation/getVersions", { quotationId });
  return toList<any>(res.data).map((v) => ({
    ...v,
    charges: toList<ChargeLine>(v.charges).map((c) => ({ ...c, containerSplit: toList(c?.containerSplit) })),
  }));
}

export function saveVersion(v: QuotationVersion) {
  return api.call(v.id ? "quotation/updateVersion" : "quotation/addVersion", v);
}

/** blankItem() from quotation.component.ts */
export function blankCharge(gstPercent = 18): ChargeLine {
  return {
    chargeTypeId: "", categoryType: "", chargeType: "", chargeDescription: "",
    unit: "CONTAINER", currency: "USD",
    buyingRate: 0, sellingRate: 0, noOfUnits: 1, exRate: 1,
    buyingAmount: 0, sellingAmount: 0, pl: 0,
    atActuals: false, ifApplicable: false, gst: true,
    gstPer: gstPercent, cess1: 0, cess2: 0, gstAmount: 0,
    remarks: "", containerSplit: [],
  };
}

/** calcItem() — amounts in INR (rate × units × exchange rate). */
export function calcCharge(it: ChargeLine): ChargeLine {
  const ex = +it.exRate || 1;
  const units = +it.noOfUnits || 0;
  const buyingAmount = +((+it.buyingRate || 0) * units * ex).toFixed(2);
  const sellingAmount = +((+it.sellingRate || 0) * units * ex).toFixed(2);
  return {
    ...it,
    buyingAmount,
    sellingAmount,
    pl: +(sellingAmount - buyingAmount).toFixed(2),
    gstAmount: it.gst ? +((sellingAmount * (+(it.gstPer ?? 0) || 0)) / 100).toFixed(2) : 0,
  };
}

/** needsExRate(): a foreign-currency line must have an exchange rate other than 0 / 1. */
export function needsExRate(it: ChargeLine): boolean {
  const cur = `${it.currency || "INR"}`.toUpperCase();
  if (cur === "INR") return false;
  const r = +it.exRate || 0;
  return r <= 0 || r === 1;
}

/** recalcVersion() */
export function totalsOf(charges: ChargeLine[], roundingMode?: string) {
  const net = charges.reduce((s, c) => s + (+c.sellingAmount || 0), 0);
  const gst = charges.reduce((s, c) => s + (+c.gstAmount || 0), 0);
  let gross = net + gst;
  switch (roundingMode) {
    case "ROUND UP": gross = Math.ceil(gross); break;
    case "ROUND DOWN": gross = Math.floor(gross); break;
    case "NEAREST": gross = Math.round(gross); break;
  }
  return {
    netTotal: +net.toFixed(2),
    gstTotal: +gst.toFixed(2),
    grossTotal: +gross.toFixed(2),
  };
}

export const ROUNDING_MODES = ["NONE", "ROUND UP", "ROUND DOWN", "NEAREST"];
export const PRINT_FORMATS = ["QUOTATION DETAILED"];

/** expContract/forQuotation: contracts that match the quotation's company / route on a date. */
export async function contractsForQuotation(body: {
  company?: string;
  shipmentType?: string;
  originPort?: string;
  destinationPort?: string;
  date: string;
  all?: boolean;
}) {
  const res = await api.call("expContract/forQuotation", body);
  return { list: toList<any>(res.data), totalOnDate: Number(res.totalOnDate ?? 0) };
}

/* ─────────────────────────── Buy rates ─────────────────────────── */

export type BuyRateCharge = { chargeHead: string; basis: string; amount: number | string; remarks: string };

export type BuyRate = {
  id?: number;
  companyType?: string;
  companyName?: string;
  portOfLoading?: string;
  portOfDestination?: string;
  shipmentType?: string;
  cargoType?: string;
  containerType?: string;
  validFrom?: string;
  validTo?: string;
  currency?: string;
  totalAmount?: number | string;
  remarks?: string;
  status?: number;
  charges?: BuyRateCharge[] | string;
  createdAt?: string;
  [key: string]: any;
};

export type BuyRateFilters = {
  companyType?: string;
  companyName?: string;
  portOfLoading?: string;
  portOfDestination?: string;
  dateFrom?: string;
  dateTo?: string;
  status?: number | null;
};

export function fetchBuyRates(page: number, limit: number, f: BuyRateFilters) {
  return fetchPaged<BuyRate>("buyrate/getBuyRates", pageBody(page, limit, { ...f, status: f.status ?? "null" }));
}

export function saveBuyRate(r: BuyRate, charges: BuyRateCharge[]) {
  const total = charges.reduce((t, c) => t + (parseFloat(String(c.amount)) || 0), 0);
  return api.call(r.id ? "buyrate/update" : "buyrate/create", { ...r, charges, totalAmount: String(total) });
}

export const deleteBuyRates = (ids: number[]) => api.call("buyrate/bulkUpdate", { ids, status: 2 });
