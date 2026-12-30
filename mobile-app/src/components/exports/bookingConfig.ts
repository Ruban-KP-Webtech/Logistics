// export.component.ts `booking` FormGroup, grouped into the sections the
// web shows on the Main / Description / Container / BL / Trans-Shipment /
// Remarks tabs. Keys are the exact form-control names the API stores.

import { BOOKING_STATUSES } from "@/api/exports";
import { SHIPMENT_TYPES, WT_UNITS, opts } from "@/api/masters";
import type { FieldDef } from "@/components/exports/FieldGrid";

export const BOOKING_HEADER: FieldDef[] = [
  { key: "shipmentType", label: "Shipment Type", type: "picker", options: opts(SHIPMENT_TYPES), allowFreeText: false },
  { key: "bookingNo", label: "Booking No", type: "readonly" },
  { key: "bookingDate", label: "Booking Date", type: "date" },
  { key: "bookingStatus", label: "Booking Status", type: "select", options: BOOKING_STATUSES },
  { key: "bookingRef", label: "Booking Ref", type: "text" },
  { key: "placeOfReceipt", label: "Place Of Receipt", type: "text", upper: true },
  { key: "originPort", label: "Origin Port", type: "port", required: true },
  { key: "destinationPort", label: "Destination Port", type: "port", required: true },
  { key: "placeOfDelivery", label: "Place Of Delivery", type: "text", upper: true },
  { key: "bookingParty", label: "Booking Party", type: "company", required: true },
  { key: "salesContact", label: "Sales Contact", type: "picker" },
  { key: "customerCare", label: "Customer Care", type: "picker" },
];

export const BOOKING_PARTIES: FieldDef[] = [
  { key: "shipper", label: "Shipper", type: "company", companyType: "SHIPPER", required: true },
  { key: "shipperBranch", label: "Shipper Branch", type: "picker" },
  { key: "shipperPo", label: "Shipper PO", type: "text" },
  { key: "shipperRef", label: "Shipper Ref", type: "text" },
  { key: "consignee", label: "Consignee", type: "company", companyType: "CONSIGNEE", required: true },
  { key: "consigneeBranch", label: "Consignee Branch", type: "picker" },
  { key: "consigneeRef", label: "Consignee Ref", type: "text" },
  { key: "forwarder", label: "Forwarder", type: "company", companyType: "FORWARDER" },
  { key: "forwarderInternal", label: "Forwarder is internal", type: "checkbox" },
  { key: "forwarderRef", label: "Forwarder Ref", type: "text" },
  { key: "customHouseAgent", label: "Custom House Agent", type: "company", companyType: "CHA" },
  { key: "chaInternal", label: "CHA is internal", type: "checkbox" },
  { key: "customHouseAgentRef", label: "CHA Ref", type: "text" },
  { key: "transporter", label: "Transporter", type: "company", companyType: "TRANSPORTER" },
  { key: "transporterRef", label: "Transporter Ref", type: "text" },
  { key: "liner", label: "Liner", type: "company", companyType: "LINER" },
  { key: "linerBranch", label: "Liner Branch", type: "picker" },
  { key: "coloader", label: "Coloader", type: "company", companyType: "COLOADER" },
  { key: "coloaderBranch", label: "Coloader Branch", type: "picker" },
  { key: "coloaderRef", label: "Coloader Ref", type: "text" },
  { key: "notifyParty", label: "Notify Party", type: "company", companyType: "NOTIFY_PARTY" },
  { key: "notifyPartyRef", label: "Notify Party Ref", type: "text" },
  { key: "overseasAgent", label: "Overseas Agent", type: "company", companyType: "OVERSEAS_AGENT" },
  { key: "overseasAgentRef", label: "Overseas Agent Ref", type: "text" },
  { key: "containerFreightStation", label: "Container Freight Station", type: "company", companyType: "CFS" },
  { key: "refBooking", label: "Ref Booking", type: "text" },
  { key: "icd", label: "ICD", type: "checkbox" },
];

export const BOOKING_VESSEL: FieldDef[] = [
  { key: "vesselName", label: "Vessel Name", type: "picker", upper: true },
  { key: "voyageNo", label: "Voyage No", type: "text", upper: true },
  { key: "rotationNo", label: "Rotation No", type: "text" },
  { key: "vesselCutOffDate", label: "Vessel Cut Off", type: "date" },
  { key: "cargoCutOff", label: "Cargo Cut Off", type: "date" },
  { key: "vesselArrival", label: "Vessel Arrival", type: "date" },
  { key: "linerBkNo", label: "Liner Booking No", type: "text", upper: true },
  { key: "linerBkgDate", label: "Liner Booking Date", type: "date" },
  { key: "agentApprovedDate", label: "Agent Approved Date", type: "date" },
];

export const BOOKING_SHIPMENT: FieldDef[] = [
  { key: "commodity", label: "Commodity", type: "text" },
  { key: "cargoType", label: "Cargo Type", type: "picker" },
  { key: "packageDetails", label: "Package Details", type: "picker" },
  { key: "noOfPackages", label: "No Of Packages", type: "number" },
  { key: "packageType", label: "Package Type", type: "picker" },
  { key: "grossWt", label: "Gross Wt", type: "number" },
  { key: "netWt", label: "Net Wt", type: "number" },
  { key: "wtUnit", label: "WT Unit", type: "select", options: WT_UNITS, required: true },
  { key: "volumeCbm", label: "Volume (CBM)", type: "number" },
  { key: "noOfContainer", label: "No Of Container", type: "text" },
  { key: "stuffingType", label: "Stuffing Type", type: "select", options: ["FACTORY", "DPD", "CFS"] },
  { key: "freightPaymentMode", label: "Freight Payment", type: "select", options: ["PREPAID", "COLLECT"] },
  { key: "natureOfContract", label: "Nature Of Contract", type: "text" },
  { key: "cargoReceivedDate", label: "Cargo Received Date", type: "date" },
  { key: "blType", label: "BL Type", type: "select", options: ["DIRECT", "HOUSE", "PART", "SWITCH"] },
  { key: "consolMode", label: "Consol Mode", type: "select", options: ["CY/CY", "CY/CFS", "CFS/CY", "CFS/CFS"] },
  { key: "isConsol", label: "Consol", type: "checkbox" },
  { key: "dgCargo", label: "DG Cargo", type: "checkbox" },
  { key: "remarks", label: "Remarks", type: "textarea" },
];

export const BOOKING_DESCRIPTION: FieldDef[] = [
  { key: "goodsDescription", label: "Goods Description", type: "textarea" },
  { key: "marksAndNos", label: "Marks & Nos", type: "textarea" },
  { key: "sbDetails", label: "SB Details", type: "textarea" },
];

export const BOOKING_STUFFING: FieldDef[] = [
  { key: "stuffedBy", label: "Stuffed By", type: "text" },
  { key: "plotYard", label: "Plot / Yard", type: "text" },
  { key: "plotValidityDt", label: "Plot Validity", type: "date" },
  { key: "placeOfLoading", label: "Place Of Loading", type: "text" },
  { key: "fumigationDate", label: "Fumigation Date", type: "date" },
  { key: "insuranceDate", label: "Insurance Date", type: "date" },
  { key: "surveyDate", label: "Survey Date", type: "date" },
  { key: "lashingDate", label: "Lashing Date", type: "date" },
];

export const BOOKING_BL: FieldDef[] = [
  { key: "hblNo", label: "HBL No", type: "text", upper: true },
  { key: "hblDate", label: "HBL Date", type: "date" },
  { key: "mblNo", label: "MBL No", type: "text", upper: true },
  { key: "mblDate", label: "MBL Date", type: "date" },
  { key: "oblNo", label: "OBL No", type: "text", upper: true },
  { key: "oblDate", label: "OBL Date", type: "date" },
  { key: "siReceivedDt", label: "SI Received Date", type: "date" },
];

export const BOOKING_TRANSPORT: FieldDef[] = [
  { key: "pickupLocation", label: "Pickup Location", type: "text" },
  { key: "deliveryLocation", label: "Delivery Location", type: "text" },
  { key: "transitDays", label: "Transit Days", type: "number" },
  { key: "deliveryDate", label: "Delivery Date", type: "date" },
  { key: "amsSubmission", label: "AMS Submission", type: "date" },
];

export const BOOKING_REMARKS: FieldDef[] = [
  { key: "internalRemarks", label: "Internal Remarks", type: "textarea" },
  { key: "customerRemarks", label: "Customer Remarks", type: "textarea" },
];

/** contEdit — the container row fields kept on mobile (the rest are preserved). */
export const CONTAINER_FIELDS: FieldDef[] = [
  { key: "contNo", label: "Container No", type: "text", upper: true },
  { key: "contType", label: "Container Type", type: "picker" },
  { key: "ownership", label: "Ownership", type: "select", options: ["LEASED", "OWNED"] },
  { key: "linerSealNo", label: "Liner Seal No", type: "text", upper: true },
  { key: "customSealNo", label: "Custom Seal No", type: "text", upper: true },
  { key: "exciseSealNo", label: "OT / Excise Seal No", type: "text", upper: true },
  { key: "noOfPkg", label: "No Of Pkg", type: "number" },
  { key: "packageType", label: "Package Type", type: "text" },
  { key: "grossWt", label: "Gross Wt", type: "number" },
  { key: "netWt", label: "Net Wt", type: "number" },
  { key: "volumeCbm", label: "Volume (CBM)", type: "number" },
  { key: "vgmWeight", label: "VGM Weight", type: "number" },
  { key: "invoiceNo", label: "Invoice No", type: "text" },
  { key: "sbNo", label: "SB No", type: "text" },
  { key: "stuffingDate", label: "Stuffing Date", type: "date" },
  { key: "goodsDescription", label: "Goods Description", type: "textarea" },
];

/** invEdit — Commercial Invoice tab. */
export const INVOICE_FIELDS: FieldDef[] = [
  { key: "invNo", label: "Invoice No", type: "text", upper: true },
  { key: "invDate", label: "Invoice Date", type: "date" },
  { key: "invoiceValue", label: "Invoice Value", type: "number" },
  { key: "invCurrency", label: "Currency", type: "select", options: ["INR", "USD", "EUR", "GBP", "AED"] },
  { key: "exchangeRate", label: "Ex. Rate", type: "number" },
  { key: "shipmentTerms", label: "Shipment Terms", type: "picker" },
  { key: "packages", label: "Packages", type: "number" },
  { key: "grossWt", label: "Gross Wt", type: "number" },
  { key: "netWt", label: "Net Wt", type: "number" },
  { key: "goodsDesc", label: "Goods Description", type: "textarea" },
  { key: "marksAndNos", label: "Marks & Nos", type: "textarea" },
];

/** sbEdit — Shipping Bill tab (main fields). */
export const SB_FIELDS: FieldDef[] = [
  { key: "sbNo", label: "SB No", type: "text", upper: true },
  { key: "sbDate", label: "SB Date", type: "date" },
  { key: "fobValue", label: "FOB Value", type: "number" },
  { key: "fobCurrency", label: "FOB Currency", type: "select", options: ["INR", "USD", "EUR", "GBP", "AED"] },
  { key: "egmNo", label: "EGM No", type: "text" },
  { key: "movementDate", label: "Movement Date", type: "date" },
  { key: "chaName", label: "CHA Name", type: "text" },
  { key: "commodity", label: "Commodity", type: "text" },
  { key: "drawbackAmount", label: "Drawback Amount", type: "number" },
  { key: "examineDate", label: "Examine Date", type: "date" },
  { key: "clearanceDate", label: "Clearance Date", type: "date" },
];
