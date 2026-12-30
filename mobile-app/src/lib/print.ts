// Print / PDF for quotations, bills and bills of lading.
// The web opens a window with HTML and calls window.print(); here the same
// HTML goes to expo-print (system print dialog) or to a PDF that is shared.

import * as Print from "expo-print";
import * as Sharing from "expo-sharing";

/** quotation.component.ts `company` — the letterhead used on prints. */
export const LETTERHEAD = {
  name: "SHIPPING SERVICE PRIVATE LIMITED",
  addr: "S-16, 15th, Main Rd, Guindy Industrial Estate, SIDCO Industrial Estate, Guindy, Chennai, Greater Chennai, Tamil Nadu 600032, INDIA.",
};

/** quotation.component.ts defaultTerms — always printed. */
export const DEFAULT_TERMS = [
  "Above quote does not include detention and demurrage.",
  "CFS / Liner / Freight forwarder Charges at actual / AAI / Airlines.",
  "If any other charges / levies will be at your Cost with prior information.",
  "The above said charges are on per container / shipment / invoice basis whichever is higher.",
  "A joint survey shall be arranged at the time of dispute with the Liners (container damage or any others) if and when applicable.",
  "De-stuffing of cargo / any other special handling will be actual with prior information.",
  "Loading and Unloading charges if any will be at actual.",
  'All Carriers have "Limited Liability" of cargo. It is highly recommended that cargo insurance be obtained to ensure your product is fully covered.',
];

export const esc = (v: unknown) =>
  `${v ?? ""}`.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const money = (n: unknown) =>
  (+(n as any) || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const dmy = (x: unknown) => {
  if (!x) return "N/A";
  const d = new Date(String(x));
  if (Number.isNaN(d.getTime())) return String(x);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
};

export const BASE_CSS = `
  *{box-sizing:border-box;} body{font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#111;padding:20px;}
  .hdr{text-align:center;border-bottom:2px solid #000;padding-bottom:6px;margin-bottom:6px;}
  .hdr .co{font-size:18px;font-weight:bold;letter-spacing:.5px;}
  .hdr .ad{font-size:10px;margin-top:2px;}
  .title{text-align:center;font-size:15px;font-weight:bold;letter-spacing:2px;margin:8px 0;}
  .meta{width:100%;font-size:12px;margin-bottom:6px;} .meta td{padding:2px 4px;} .b{font-weight:bold;}
  table.box{width:100%;border-collapse:collapse;} table.box td,table.box th{border:1px solid #000;padding:4px 6px;font-size:11px;}
  .lbl{font-weight:bold;background:#f4f4f4;width:14%;}
  table.grid{width:100%;border-collapse:collapse;margin-top:4px;}
  table.grid th,table.grid td{border:1px solid #000;padding:4px 6px;font-size:11px;vertical-align:top;}
  table.grid th{background:#f0f0f0;}
  .r{text-align:right;} .c{text-align:center;} .pre{white-space:pre-wrap;}
  .words{border:1px solid #000;padding:5px 8px;font-weight:bold;font-size:11px;margin-top:6px;}
  .tc{margin-top:14px;} .tc h4{margin:0 0 4px;} .tc ol{margin:0;padding-left:18px;} .tc li{margin-bottom:2px;font-size:10.5px;}
  .stamp{color:#b91c1c;border:2px solid #b91c1c;display:inline-block;padding:2px 10px;font-weight:bold;letter-spacing:2px;}
`;

export function letterhead() {
  return `<div class="hdr"><div class="co">${esc(LETTERHEAD.name)}</div><div class="ad">${esc(LETTERHEAD.addr)}</div></div>`;
}

export function page(title: string, body: string) {
  return `<html><head><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title><style>${BASE_CSS}</style></head><body>${body}</body></html>`;
}

/** System print dialog. */
export async function printHtml(html: string) {
  await Print.printAsync({ html });
}

/** Render to PDF and open the share sheet (WhatsApp, mail, Drive …). */
export async function shareHtmlAsPdf(html: string, fileTitle: string) {
  const { uri } = await Print.printToFileAsync({ html });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: "application/pdf", dialogTitle: fileTitle, UTI: "com.adobe.pdf" });
  } else {
    await Print.printAsync({ uri });
  }
}

/* ── Quotation (quotation.component.ts printVersion) ───────────────── */

export function quotationHtml(q: Record<string, any>, v: Record<string, any>, charges: Record<string, any>[]) {
  const exRate = charges[0]?.exRate || 1;
  let sumAmount = 0;
  let sumTotal = 0;
  const rows = charges
    .map((c, i) => {
      const total = (+c.sellingAmount || 0) + (+c.gstAmount || 0);
      sumAmount += +c.sellingAmount || 0;
      sumTotal += total;
      return `<tr>
        <td class="c">${i + 1}</td><td>${esc(c.chargeType || c.categoryType)}</td>
        <td class="c">${esc(c.noOfUnits)}</td><td class="c">${esc(c.unit)}</td><td class="c">${esc(c.currency)}</td>
        <td class="r">${money(c.sellingRate)}</td><td class="r">${money(c.sellingAmount)}</td>
        <td class="r">${(+c.gstPer || 0).toFixed(2)}</td><td class="r">${money(total)}</td><td>${esc(c.remarks)}</td>
      </tr>`;
    })
    .join("");

  const extra = `${q.termsConditions || ""}`
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  const terms = [...DEFAULT_TERMS, ...extra].map((t) => `<li>${esc(t)}</li>`).join("");

  const body = `
    ${letterhead()}
    <div class="title">QUOTATION</div>
    <table class="meta">
      <tr><td><span class="b">QUOTE REFERENCE NO :</span> ${esc(q.quotationRef || q.quotationNo)}</td>
          <td style="text-align:right;"><span class="b">DATE :</span> ${dmy(v.versionDate || q.quotationDate)}</td></tr>
      <tr><td><span class="b">YOUR REFERENCE NO :</span> ${esc(q.partyRef || "N/A")}</td>
          <td style="text-align:right;"><span class="b">SALES CONTACT :</span> ${esc(q.salesContact)}</td></tr>
    </table>
    <table class="box">
      <tr><td class="lbl">COMPANY</td><td colspan="3">${esc(q.company)}</td></tr>
      <tr><td class="lbl">TERMS</td><td>${esc(q.shipmentTerm)}</td><td class="lbl">COMMODITY</td><td>${esc(q.cargoType)}</td></tr>
      <tr><td class="lbl">WEIGHT/VOLUME</td><td>${esc(q.grossWt || q.volumeCbm)}</td><td class="lbl">POL</td><td>${esc(q.originPort)}</td></tr>
      <tr><td class="lbl">MODE</td><td>${esc(q.shipmentType)}</td><td class="lbl">POD</td><td>${esc(q.destinationPort)}</td></tr>
      <tr><td class="lbl">PICK UP LOCATION</td><td>${esc(q.pickupLocation || "N/A")}</td><td class="lbl">DROP LOCATION</td><td>${esc(q.deliveryLocation || "N/A")}</td></tr>
    </table>
    <div class="b" style="margin:8px 0 2px;">Ex.Rate : ${esc(exRate)}</div>
    <table class="grid">
      <thead><tr><th>SL.NO</th><th>Charge Type</th><th>Qty</th><th>Unit</th><th>Curr.</th><th>Rate</th><th>Amount</th><th>Tax %</th><th>Total</th><th>Remarks</th></tr></thead>
      <tbody>
        ${rows || '<tr><td colspan="10" class="c">No charges</td></tr>'}
        <tr><td colspan="6" class="r b">TOTAL</td><td class="r b">${money(sumAmount)}</td><td></td><td class="r b">${money(sumTotal)}</td><td></td></tr>
        <tr><td colspan="8" class="r b">ESTIMATED TOTAL</td><td class="r b">${money(v.grossTotal)}</td><td></td></tr>
      </tbody>
    </table>
    <div class="words">TOTAL IN WORDS : ${esc(v.amountInWords)}</div>
    <div class="tc"><h4>Terms &amp; Conditions</h4><ol>${terms}</ol></div>`;
  return page(`QUOTATION_${q.quotationNo || ""}`, body);
}

/* ── Bill (exp-billing print) — data layout of the web's bill print ── */

export function billHtml(b: Record<string, any>) {
  const draft = b.billStatus === "DRAFT_BILL";
  const purchase = b.billKind === "PURCHASE";
  const title = draft ? "PROFORMA" : purchase ? "PURCHASE BILL" : `${b.billType || "TAX INVOICE"}`.toUpperCase();
  const party = purchase ? b.billFromName : b.billToName;
  const partyAddr = purchase ? b.billFromAddress : b.billToAddress;
  const rows = (b.items || [])
    .map(
      (it: any, i: number) => `<tr>
      <td class="c">${i + 1}</td><td>${esc(it.chargeType)}</td><td class="c">${esc(it.noOfUnits)}</td>
      <td class="c">${esc(it.unit)}</td><td class="c">${esc(it.currency)}</td><td class="r">${money(it.ratePerUnit)}</td>
      <td class="r">${esc(it.exchangeRate)}</td><td class="r">${money(it.netLc)}</td><td class="r">${esc(it.taxPct)}</td>
      <td class="r">${money(it.taxLc)}</td><td class="r">${money(it.grossLc)}</td></tr>`,
    )
    .join("");
  const gst = b.gstSplit || {};
  const body = `
    ${letterhead()}
    <div class="title">${esc(title)} ${b.billStatus === "CANCELLED" ? '<span class="stamp">CANCELLED</span>' : ""}</div>
    <table class="meta">
      <tr><td><span class="b">BILL NO :</span> ${esc(b.billNo || "DRAFT")}</td><td style="text-align:right;"><span class="b">DATE :</span> ${dmy(b.billDate)}</td></tr>
      <tr><td><span class="b">BOOKING NO :</span> ${esc(b.bookingNo)}</td><td style="text-align:right;"><span class="b">PLACE OF SUPPLY :</span> ${esc(b.placeOfSupply)}</td></tr>
    </table>
    <table class="box">
      <tr><td class="lbl">${purchase ? "VENDOR" : "BILL TO"}</td><td colspan="3"><b>${esc(party)}</b><div class="pre">${esc(partyAddr)}</div></td></tr>
      <tr><td class="lbl">MBL NO</td><td>${esc(b.mblNo)}</td><td class="lbl">HBL NO</td><td>${esc(b.hblNo)}</td></tr>
      <tr><td class="lbl">VESSEL / VOY</td><td>${esc([b.vessel, b.voyageNo].filter(Boolean).join(" / "))}</td><td class="lbl">SB NO</td><td>${esc(b.sbNo)}</td></tr>
      <tr><td class="lbl">CONTAINERS</td><td>${esc(b.containerNos)}</td><td class="lbl">PACKAGES</td><td>${esc(b.noOfPackages)}</td></tr>
    </table>
    <table class="grid">
      <thead><tr><th>#</th><th>Charge</th><th>Units</th><th>Unit</th><th>Curr</th><th>Rate</th><th>Ex.Rate</th><th>Net (INR)</th><th>Tax %</th><th>Tax (INR)</th><th>Gross (INR)</th></tr></thead>
      <tbody>
        ${rows || '<tr><td colspan="11" class="c">No lines</td></tr>'}
        <tr><td colspan="7" class="r b">NET</td><td class="r b">${money(b.netAmount)}</td><td></td><td class="r b">${money(b.gstAmount)}</td><td class="r b">${money(b.totalAmount)}</td></tr>
      </tbody>
    </table>
    <table class="box" style="margin-top:6px;">
      <tr><td class="lbl">CGST</td><td class="r">${money(gst.cgst)}</td><td class="lbl">SGST</td><td class="r">${money(gst.sgst)}</td><td class="lbl">IGST</td><td class="r">${money(gst.igst)}</td></tr>
    </table>
    <div class="words">AMOUNT IN WORDS : ${esc(b.amountInWords)}</div>
    ${b.remarks ? `<div style="margin-top:8px;"><b>Remarks:</b> <span class="pre">${esc(b.remarks)}</span></div>` : ""}`;
  return page(`${title}_${b.billNo || b.id}`, body);
}

/* ── Bill of Lading ────────────────────────────────────────────────── */

export function blHtml(bl: Record<string, any>) {
  const p = bl.parties || {};
  const party = (k: string, label: string) =>
    `<td style="width:50%;"><div class="b">${label}</div><div>${esc(p[k]?.printName || p[k]?.name)}</div><div class="pre">${esc(p[k]?.address)}</div></td>`;
  const conts = (bl.containers || [])
    .map(
      (c: any) => `<tr><td>${esc(c.contNo)}</td><td>${esc(c.contType)}</td><td>${esc([c.linerSealNo, c.customSealNo, c.otSealNo].filter(Boolean).join(" / "))}</td>
      <td class="r">${esc(c.docNoOfPkgs)}</td><td class="r">${esc(c.docGrossWt)}</td><td class="r">${esc(c.docNetWt)}</td><td class="r">${esc(c.docVolume)}</td></tr>`,
    )
    .join("");
  const draft = bl.blStatus === "DRAFT_BL";
  const body = `
    ${letterhead()}
    <div class="title">BILL OF LADING ${draft ? '<span class="stamp">DRAFT</span>' : ""}</div>
    <table class="meta"><tr><td><span class="b">BL NO :</span> ${esc(bl.blNo)} (${esc(bl.blType)})</td>
      <td style="text-align:right;"><span class="b">DATE OF ISSUE :</span> ${dmy(bl.dateOfIssue)}</td></tr></table>
    <table class="box">
      <tr>${party("shipper", "SHIPPER")}${party("forwarder", "FORWARDING AGENT")}</tr>
      <tr>${party("consignee", "CONSIGNEE")}${party("overseasAgent", "DELIVERY AGENT")}</tr>
      <tr>${party("notify1", "NOTIFY PARTY")}${party("notify2", "ALSO NOTIFY")}</tr>
    </table>
    <table class="box" style="margin-top:6px;">
      <tr><td class="lbl">PLACE OF RECEIPT</td><td>${esc(bl.placeOfReceipt)}</td><td class="lbl">PORT OF LOADING</td><td>${esc(bl.portOfLoading)}</td></tr>
      <tr><td class="lbl">PORT OF DISCHARGE</td><td>${esc(bl.portOfDischarge)}</td><td class="lbl">PLACE OF DELIVERY</td><td>${esc(bl.placeOfDelivery)}</td></tr>
      <tr><td class="lbl">VESSEL / VOY</td><td>${esc([bl.vessel, bl.voyageNo].filter(Boolean).join(" / "))}</td><td class="lbl">FINAL DESTINATION</td><td>${esc(bl.finalDestination)}</td></tr>
    </table>
    <table class="grid">
      <thead><tr><th>Marks &amp; Nos</th><th>No. &amp; Kind of Packages / Description</th><th>Gross Wt</th><th>Net Wt</th><th>Volume (CBM)</th></tr></thead>
      <tbody><tr>
        <td class="pre">${esc(bl.marksAndNos)}</td>
        <td><div class="b">${esc(bl.noOfPackages)} ${esc(bl.packageType)}</div><div class="pre">${esc(bl.description)}</div></td>
        <td class="r">${esc(bl.grossWt)}</td><td class="r">${esc(bl.netWt)}</td><td class="r">${esc(bl.volumeCbm)}</td>
      </tr></tbody>
    </table>
    ${conts ? `<table class="grid"><thead><tr><th>Container No</th><th>Type</th><th>Seals</th><th>Pkgs</th><th>Gross Wt</th><th>Net Wt</th><th>Volume</th></tr></thead><tbody>${conts}</tbody></table>` : ""}
    <table class="box" style="margin-top:6px;">
      <tr><td class="lbl">FREIGHT</td><td>${esc(bl.freightText || bl.freight)}</td><td class="lbl">PAYABLE AT</td><td>${esc(bl.freightPayable)}</td></tr>
      <tr><td class="lbl">NO. OF ORIGINALS</td><td>${esc(bl.noOfOriginals)}</td><td class="lbl">PLACE OF ISSUE</td><td>${esc(bl.placeOfIssue)}</td></tr>
      <tr><td class="lbl">SHIPPED ON BOARD</td><td>${bl.shippedOnBoard ? dmy(bl.shippedOnBoardDate) : "—"}</td><td class="lbl">RELEASE</td><td>${esc(bl.releaseType)}</td></tr>
    </table>`;
  return page(`BL_${bl.blNo || bl.id}`, body);
}
