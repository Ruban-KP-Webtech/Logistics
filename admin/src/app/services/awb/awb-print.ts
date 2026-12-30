// Airway bill printing — shared by Export Booking (Airway Bill tab / AWB Bill) and Export → Airway Bill.
//   `b` is a booking as the booking form / expBooking/getAirwayBills returns it
//   (HAWB = hblNo, MAWB = mblNo, flight in flightNo / departureDate, AWB extras in awb* fields).

const esc = (v: any) => `${v ?? ''}`.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' } as any)[c]);
const day = (v: any) => { if (!v) return ''; const x = new Date(v); return isNaN(x.getTime()) ? esc(v) : x.toLocaleDateString('en-GB'); };

export const AWB_STATUSES = ['DRAFT', 'ISSUED'];
export const AWB_TYPES = ['DIRECT', 'CONSOL', 'BACK TO BACK'];

/** airport code from a port text like "CHENNAI(MAA),INDIA" → MAA */
export function airportCode(port: string): string {
  const m = `${port || ''}`.match(/\(([A-Z0-9]{3,5})\)/i);
  return m ? m[1].toUpperCase() : `${port || ''}`.split(/[,(]/)[0].trim();
}

/** chargeable weight (kg) = higher of gross weight and volume weight (1 CBM = 167 kg) */
export function chargeableWeight(b: any): number {
  let gross = +b?.grossWt || 0;
  const unit = `${b?.wtUnit || ''}`.toUpperCase();
  if (unit === 'LBS') gross = gross * 0.453592;
  if (unit === 'TON') gross = gross * 1000;
  const vol = (+b?.volumeCbm || 0) * 167;
  return Math.round(Math.max(gross, vol) * 10) / 10;
}

/** AWB total freight = rate per kg × chargeable weight (blank when no rate) */
export function awbFreight(b: any): number {
  const r = +b?.awbRatePerKg || 0;
  return r ? Math.round(r * chargeableWeight(b) * 100) / 100 : 0;
}

/**
 * House air waybill (IATA-style layout). A DRAFT AWB prints with a DRAFT watermark.
 * Returns false when the pop-up was blocked.
 */
export function printAwb(b: any, o: { companyName: string; shipperAddress?: string; consigneeAddress?: string }): boolean {
  const box = (label: string, value: any, cls = '') => `<div class="b ${cls}"><div class="l">${label}</div><div class="v">${value || '&nbsp;'}</div></div>`;
  const prepaid = `${b.freightPaymentMode || 'PREPAID'}`.toUpperCase() !== 'COLLECT';
  const from = airportCode(b.originPort), to = airportCode(b.destinationPort);
  const draft = `${b.awbStatus || 'DRAFT'}`.toUpperCase() === 'DRAFT';
  const chg = chargeableWeight(b), freight = awbFreight(b);
  const money = (n: number) => n ? n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
  const goods = [b.goodsDescription || b.commodity, b.dimension ? `DIMS: ${b.dimension}` : '', b.volumeCbm ? `VOL: ${b.volumeCbm} CBM` : '']
    .filter(Boolean).map(esc).join('\n');
  const shipperAddr = b.awbShipperAddress || o.shipperAddress || '';
  const consigneeAddr = b.awbConsigneeAddress || o.consigneeAddress || '';
  const handling = [b.awbHandlingInfo, b.dgCargo ? 'DANGEROUS GOODS AS PER ATTACHED SHIPPER\'S DECLARATION' : '', b.marksAndNos ? `MARKS: ${b.marksAndNos}` : '']
    .filter(Boolean).map(esc).join(' · ');

  const w = window.open('', '_blank', 'width=1000,height=900');
  if (!w) return false;
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>AWB ${esc(b.hblNo || b.mblNo || b.bookingNo || '')}</title><style>
    @page { size: A4; margin: 8mm; } * { box-sizing: border-box; }
    body { font-family: Arial, Helvetica, sans-serif; font-size: 10.5px; margin: 0; text-transform: uppercase; color: #000; }
    .awb { border: 1.5px solid #000; position: relative; } .row { display: flex; } .row > * { flex: 1; }
    .b { border: .5px solid #000; padding: 3px 5px; min-height: 34px; } .b .l { font-size: 8px; color: #333; text-transform: none; }
    .b .v { font-weight: bold; white-space: pre-line; margin-top: 2px; } .tall { min-height: 78px; }
    .top { display: flex; justify-content: space-between; align-items: center; padding: 6px 8px; border-bottom: 1.5px solid #000; font-size: 13px; font-weight: bold; }
    table { width: 100%; border-collapse: collapse; } th, td { border: .5px solid #000; padding: 4px; vertical-align: top; }
    th { font-size: 8px; font-weight: normal; text-transform: none; } td { font-weight: bold; } .goods { white-space: pre-line; height: 150px; }
    .r { text-align: right; } .sign { min-height: 60px; }
    .wm { position: absolute; top: 38%; left: 0; right: 0; text-align: center; font-size: 120px; font-weight: bold; letter-spacing: 10px;
          color: rgba(200, 0, 0, .13); transform: rotate(-25deg); pointer-events: none; z-index: 5; }
    * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  </style></head><body><div class="awb">
    ${draft ? '<div class="wm">DRAFT</div>' : ''}
    <div class="top"><span>MAWB: ${esc(b.mblNo || '')}</span><span>HOUSE AIR WAYBILL</span><span>HAWB: ${esc(b.hblNo || '')}</span></div>
    <div class="row">
      ${box("Shipper's Name and Address", `${esc(b.shipper)}\n${esc(shipperAddr)}`, 'tall')}
      ${box('Not negotiable — Air Waybill issued by', esc(o.companyName), 'tall')}
    </div>
    <div class="row">
      ${box("Consignee's Name and Address", `${esc(b.consignee)}\n${esc(consigneeAddr)}`, 'tall')}
      ${box('Accounting Information', `FREIGHT ${prepaid ? 'PREPAID' : 'COLLECT'}${b.notifyParty ? `\nNOTIFY: ${esc(b.notifyParty)}` : ''}`, 'tall')}
    </div>
    <div class="row">
      ${box("Issuing Carrier's Agent Name and City", esc(o.companyName))}
      ${box('Reference No', esc(b.bookingNo || ''))}
      ${box('AWB Type', esc(b.awbType || ''))}
    </div>
    <div class="row">
      ${box('Airport of Departure (Addr. of first carrier) and requested routing', esc(b.originPort))}
      ${box('Airport of Destination', esc(b.destinationPort))}
    </div>
    <div class="row">
      ${box('To', esc(to))}${box('By first carrier', esc(b.liner))}${box('Flight / Date', [esc(b.flightNo), day(b.departureDate)].filter(Boolean).join(' / '))}
      ${box('Currency', 'INR')}${box('WT/VAL', prepaid ? 'PP' : 'CC')}
      ${box('Declared value for carriage', esc(b.awbDeclaredCarriage || 'NVD'))}${box('Declared value for customs', esc(b.awbDeclaredCustoms || 'NCV'))}
    </div>
    <div class="row">${box('Handling Information', handling)}</div>
    <table>
      <thead><tr><th>No. of Pieces</th><th>Gross Weight</th><th>kg/lb</th><th>Rate Class</th><th>Chargeable Weight</th><th>Rate / Charge</th><th>Total</th><th style="width:38%">Nature and Quantity of Goods (incl. Dimensions or Volume)</th></tr></thead>
      <tbody><tr>
        <td class="r">${esc(b.noOfPackages)}${b.packageType ? '<br>' + esc(b.packageType) : ''}</td>
        <td class="r">${esc(b.grossWt)}</td><td>${`${b.wtUnit || 'KGS'}`.toUpperCase() === 'LBS' ? 'L' : 'K'}</td><td>${esc(b.awbRateClass || 'Q')}</td>
        <td class="r">${chg || ''}</td><td class="r">${b.awbRatePerKg ? esc(b.awbRatePerKg) : (b.tariffAmount ? esc(b.tariffAmount) : 'AS AGREED')}</td>
        <td class="r">${freight ? money(freight) : (prepaid ? 'PP' : 'CC')}</td>
        <td class="goods">${goods}</td>
      </tr></tbody>
    </table>
    <div class="row">
      ${box('Shipper certifies that the particulars on the face hereof are correct', `<br>Signature of Shipper or its Agent`, 'sign')}
      ${box('Executed on (date) at (place)', `${day(b.hblDate || new Date())} AT ${esc(b.awbIssuedAt || from)}<br><br>Signature of Issuing Carrier or its Agent — ${esc(o.companyName)}`, 'sign')}
    </div>
  </div><script>window.onload=function(){window.print();}<\/script></body></html>`);
  w.document.close();
  return true;
}

/** cargo labels: one per piece (max 300) — MAWB / HAWB, origin → destination, piece x of n. False when the pop-up was blocked. */
export function printAwbLabels(b: any): boolean {
  const n = Math.min(Math.max(parseInt(`${b.noOfPackages || ''}`, 10) || 1, 1), 300);
  const from = esc(airportCode(b.originPort)), to = esc(airportCode(b.destinationPort));
  const label = (i: number) => `<div class="lab">
    <div class="air">${esc(b.liner || 'AIRLINE')}</div>
    <div class="k">AIR WAYBILL NO</div><div class="awb">${esc(b.mblNo || '—')}</div>
    <div class="two"><div><div class="k">DESTINATION</div><div class="big">${to}</div></div><div><div class="k">ORIGIN</div><div class="mid">${from}</div></div></div>
    <div class="two"><div><div class="k">TOTAL PIECES</div><div class="mid">${n}</div></div><div><div class="k">PIECE</div><div class="mid">${i} OF ${n}</div></div></div>
    <div class="two"><div><div class="k">HAWB NO</div><div class="sm">${esc(b.hblNo || '')}</div></div><div><div class="k">WEIGHT</div><div class="sm">${esc(b.grossWt || '')} ${esc(b.wtUnit || 'KGS')}</div></div></div>
  </div>`;
  const w = window.open('', '_blank', 'width=900,height=900');
  if (!w) return false;
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>AWB Labels ${esc(b.mblNo || '')}</title><style>
    @page { size: A4; margin: 8mm; } * { box-sizing: border-box; }
    body { font-family: Arial, Helvetica, sans-serif; margin: 0; text-transform: uppercase; }
    .sheet { display: grid; grid-template-columns: 1fr 1fr; gap: 6mm; }
    .lab { border: 2px solid #000; padding: 4mm; height: 88mm; break-inside: avoid; display: flex; flex-direction: column; gap: 2mm; }
    .air { font-size: 15px; font-weight: bold; border-bottom: 2px solid #000; padding-bottom: 2mm; }
    .k { font-size: 9px; color: #333; } .awb { font-size: 24px; font-weight: bold; letter-spacing: 1px; }
    .two { display: grid; grid-template-columns: 1fr 1fr; gap: 3mm; border-top: 1px solid #000; padding-top: 1.5mm; }
    .big { font-size: 34px; font-weight: bold; line-height: 1; } .mid { font-size: 20px; font-weight: bold; } .sm { font-size: 13px; font-weight: bold; }
  </style></head><body><div class="sheet">${Array.from({ length: n }, (_, i) => label(i + 1)).join('')}</div>
  <script>window.onload=function(){window.print();}<\/script></body></html>`);
  w.document.close();
  return true;
}
