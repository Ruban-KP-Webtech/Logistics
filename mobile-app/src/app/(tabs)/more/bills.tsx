// pages/export-module/exp-billing
import { errorMessage } from "@/api/client";
import {
  BILL_ROUNDING,
  BILL_STATUSES,
  BILL_TYPES,
  cancelBill,
  deleteBill,
  fetchBills,
  finalizeBill,
  getBill,
  getBillHistory,
  getExpChargeTypes,
  logView,
  markBillPrinted,
  saveBill,
  validateBill,
  type Bill,
  type BillFilters,
  type BillItem,
} from "@/api/exports";
import { CURRENCIES, UNIT_OPTIONS, opts, typeLabel } from "@/api/masters";
import FieldGrid, { type FieldDef } from "@/components/exports/FieldGrid";
import RowsEditor from "@/components/exports/RowsEditor";
import Guard from "@/components/shared/Guard";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import ListScreen from "@/components/ui/ListScreen";
import { Button, EmptyState, ErrorState, FilterSheet, FormModal, InfoRow, LoadingState, RecordCard, Section, SegmentedTabs, toneFor } from "@/components/ui/kit";
import { SelectField, TextField } from "@/components/ui/fields";
import { MultiPickerField, YmdField } from "@/components/ui/pickers";
import { calcBill, calcItem } from "@/lib/billing";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { billHtml, printHtml, shareHtmlAsPdf } from "@/lib/print";
import { countFilters, usePagedList } from "@/lib/usePagedList";
import { useDebounce } from "@/lib/useDebounce";
import { toast } from "@/store/toastStore";
import { useEffect, useState } from "react";

const KIND_CHIPS: { label: string; value: string }[] = [
  { label: "All", value: "" },
  { label: "Selling", value: "SELLING" },
  { label: "Purchase", value: "PURCHASE" },
];
const statusLabel = (s?: string) => BILL_STATUSES.find((x) => x.key === s)?.label ?? s ?? "";

const DETAIL_SELLING: FieldDef[] = [
  { key: "billType", label: "Bill Type", type: "select", options: BILL_TYPES },
  { key: "billDate", label: "Bill Date", type: "date" },
  { key: "billToName", label: "Bill To", type: "company", required: true },
  { key: "billToBranch", label: "Bill To Branch", type: "text" },
  { key: "billToContact", label: "Contact", type: "text" },
  { key: "billToAddress", label: "Address", type: "textarea" },
  { key: "placeOfSupply", label: "Place Of Supply (State)", type: "text", upper: true },
];
const DETAIL_PURCHASE: FieldDef[] = [
  { key: "billType", label: "Bill Type", type: "select", options: BILL_TYPES },
  { key: "billDate", label: "Bill Date", type: "date" },
  { key: "billFromName", label: "Vendor", type: "company", required: true },
  { key: "billFromAddress", label: "Vendor Address", type: "textarea" },
  { key: "billFromGstin", label: "Vendor GSTIN", type: "text", upper: true },
  { key: "vendorInvoiceNo", label: "Vendor Invoice No", type: "text" },
  { key: "vendorInvoiceDate", label: "Vendor Invoice Date", type: "date" },
  { key: "placeOfSupply", label: "Place Of Supply (State)", type: "text", upper: true },
];
const DETAIL_SHIPMENT: FieldDef[] = [
  { key: "mblNo", label: "MBL No", type: "text", upper: true },
  { key: "hblNo", label: "HBL No", type: "text", upper: true },
  { key: "invoiceNo", label: "Invoice No", type: "text" },
  { key: "sbNo", label: "SB No", type: "text" },
  { key: "vessel", label: "Vessel", type: "text", upper: true },
  { key: "voyageNo", label: "Voyage No", type: "text" },
  { key: "containerNos", label: "Container Nos", type: "textarea" },
  { key: "noOfContainer", label: "No Of Container", type: "text" },
  { key: "noOfPackages", label: "No Of Packages", type: "text" },
  { key: "movementDate", label: "Movement Date", type: "date" },
  { key: "partyRefNo", label: "Party Ref No", type: "text" },
  { key: "creditPeriod", label: "Credit Period (days)", type: "number" },
  { key: "roundingMode", label: "Rounding", type: "select", options: BILL_ROUNDING },
  { key: "estimateTdsPer", label: "Estimate TDS %", type: "number" },
  { key: "taxExemption", label: "Tax Exemption", type: "checkbox" },
  { key: "rcm", label: "RCM", type: "checkbox" },
  { key: "isSez", label: "SEZ", type: "checkbox" },
  { key: "description", label: "Description", type: "textarea" },
  { key: "remarks", label: "Remarks", type: "textarea" },
];
const ITEM_FIELDS: FieldDef[] = [
  { key: "chargeType", label: "Charge Type", type: "picker" },
  { key: "noOfUnits", label: "No Of Units", type: "number" },
  { key: "ratePerUnit", label: "Rate / Unit", type: "number" },
  { key: "unit", label: "Unit", type: "picker", options: UNIT_OPTIONS },
  { key: "currency", label: "Currency", type: "select", options: CURRENCIES },
  { key: "exchangeRate", label: "Exchange Rate", type: "number" },
  { key: "taxPct", label: "Tax %", type: "number" },
  { key: "remarks", label: "Remarks", type: "text" },
];

type Filters = Omit<BillFilters, "billNo" | "billKind">;

export default function BillsScreen() {
  return (
    <Guard module="exp-billing">
      <Bills />
    </Guard>
  );
}

function Bills() {
  const [search, setSearch] = useState("");
  const q = useDebounce(search, 400);
  const [kind, setKind] = useState("");
  const [filters, setFilters] = useState<Filters>({});
  const [draft, setDraft] = useState<Filters>({});
  const [showFilters, setShowFilters] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);

  const list = usePagedList<Bill>((page, limit) => fetchBills(page, limit, { ...filters, billNo: q, billKind: kind }), [q, kind, filters]);
  const d = (k: keyof Filters) => (v: any) => setDraft((x) => ({ ...x, [k]: v }));

  return (
    <>
      <ListScreen<Bill, string>
        list={list}
        search={search}
        onSearch={setSearch}
        searchPlaceholder="Search bill no"
        chips={{ options: KIND_CHIPS, value: kind, onChange: setKind }}
        onFilterPress={() => {
          setDraft(filters);
          setShowFilters(true);
        }}
        filterCount={countFilters(filters)}
        emptyTitle="No bills"
        emptyHint="Bills are created from a booking (Create Bill)."
        keyOf={(b, i) => String(b.id ?? i)}
        renderItem={(b) => (
          <RecordCard
            title={`${b.billNo || "Draft"} · ${(b.billKind === "PURCHASE" ? b.billFromName : b.billToName) || "—"}`}
            subtitle={[b.billKind, b.billType, b.bookingNo].filter(Boolean).join(" · ")}
            status={{ label: statusLabel(b.billStatus), tone: toneFor(b.billStatus) }}
            lines={[
              [formatDate(b.billDate), typeLabel(b.shipmentType)].filter(Boolean).join(" · ") || null,
              `Net ₹${formatMoney(b.netAmount)} · GST ₹${formatMoney(b.gstAmount)} · Total ₹${formatMoney(b.totalAmount)}`,
            ]}
            onPress={() => setOpenId(b.id)}
          />
        )}
      />

      <FilterSheet
        visible={showFilters}
        onClose={() => setShowFilters(false)}
        onApply={() => {
          setFilters(draft);
          setShowFilters(false);
        }}
        onClear={() => {
          setDraft({});
          setFilters({});
          setShowFilters(false);
        }}
      >
        <MultiPickerField label="Bill Status" value={draft.billStatus ?? []} options={BILL_STATUSES.map((s) => ({ label: s.label, value: s.key }))} onChange={d("billStatus")} />
        <TextField label="Booking No" value={draft.bookingNo ?? ""} onChangeText={d("bookingNo")} autoCapitalize="characters" />
        <TextField label="Bill To / Vendor" value={draft.billToName ?? ""} onChangeText={d("billToName")} />
        <SelectField label="Bill Type" value={draft.billType ?? ""} options={[{ label: "Any", value: "" }, ...opts(BILL_TYPES)]} onChange={d("billType")} />
        <YmdField label="Bill Date From" value={draft.billFrom} onChange={d("billFrom")} />
        <YmdField label="Bill Date To" value={draft.billTo} onChange={d("billTo")} />
      </FilterSheet>

      <BillModal id={openId} onClose={() => setOpenId(null)} onChanged={() => void list.refresh()} />
    </>
  );
}

function BillModal({ id, onClose, onChanged }: { id: number | null; onClose: () => void; onChanged: () => void }) {
  const [tab, setTab] = useState<"details" | "lines" | "history">("details");
  const [bill, setBill] = useState<Bill | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [chargeNames, setChargeNames] = useState<string[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [confirm, setConfirm] = useState<"finalize" | "delete" | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");

  useEffect(() => {
    if (!id) return;
    setTab("details");
    setError(null);
    setLoading(true);
    getBill(id)
      .then((b) => {
        setBill(calcBill({ ...b, imageHead: b.imageHead || "YES", billToThirdParty: !!b.billToThirdParty, deliveryToThirdParty: !!b.deliveryToThirdParty }));
        logView("EXP_BILL", id, "VIEW");
      })
      .catch((e) => setError(errorMessage(e, "Could not open bill")))
      .finally(() => setLoading(false));
    getExpChargeTypes()
      .then((ts) => setChargeNames(ts.map((t) => t.chargeName)))
      .catch(() => setChargeNames([]));
  }, [id]);

  useEffect(() => {
    if (tab === "history" && bill?.id) getBillHistory(bill.id).then(setHistory).catch(() => setHistory([]));
  }, [tab, bill?.id]);

  const isDraft = bill?.billStatus === "DRAFT_BILL";
  const isSelling = bill?.billKind === "SELLING";
  const patch = (p: Record<string, any>) => setBill((b) => (b ? calcBill({ ...b, ...p }) : b));

  const doSave = async (): Promise<Bill | null> => {
    if (!bill) return null;
    const err = validateBill(bill);
    if (err) {
      toast.error(err);
      return null;
    }
    const r = await saveBill(bill);
    return r.data ? calcBill({ ...r.data, items: r.data.items ?? bill.items }) : bill;
  };

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    run(async () => {
      if (await doSave()) {
        toast.success("Bill saved");
        onChanged();
        onClose();
      }
    });

  const finalize = () =>
    run(async () => {
      setConfirm(null);
      const saved = await doSave();
      if (!saved) return;
      const r = await finalizeBill(saved.id);
      if (r.data) setBill(calcBill({ ...r.data, items: r.data.items ?? saved.items }));
      toast.success(r.message || "Bill finalised");
      onChanged();
    });

  const remove = () =>
    run(async () => {
      if (!bill) return;
      const r = await deleteBill(bill.id);
      toast.success(r.message || "Draft deleted");
      setConfirm(null);
      onChanged();
      onClose();
    });

  const cancel = () =>
    run(async () => {
      if (!bill) return;
      if (!cancelReason.trim()) {
        toast.error("Enter the reason for cancelling");
        return;
      }
      const r = await cancelBill(bill.id, cancelReason.trim());
      if (r.data) setBill(calcBill({ ...r.data, items: r.data.items ?? bill.items }));
      setCancelOpen(false);
      toast.success(r.message || "Bill cancelled");
      onChanged();
    });

  const print = (share: boolean) =>
    run(async () => {
      if (!bill) return;
      const html = billHtml(bill);
      logView("EXP_BILL", bill.id, "PRINT", isDraft ? "Proforma" : bill.billType || "Tax Invoice");
      if (share) await shareHtmlAsPdf(html, `Bill ${bill.billNo ?? ""}`);
      else await printHtml(html);
      if (bill.billStatus === "FINAL_BILL") {
        const r = await markBillPrinted(bill.id);
        if (r.data?.billStatus) setBill((b) => (b ? { ...b, billStatus: r.data!.billStatus } : b));
        onChanged();
      }
    });

  return (
    <FormModal
      visible={id !== null}
      title={bill ? bill.billNo || "Draft Bill" : "Bill"}
      subtitle={bill ? `${bill.billKind ?? ""} · ${statusLabel(bill.billStatus)}` : undefined}
      onClose={onClose}
      actionLabel={isDraft ? "Save" : undefined}
      onAction={() => void save()}
      busy={busy}
      tabs={
        <SegmentedTabs
          value={tab}
          onChange={setTab}
          tabs={[
            { key: "details", label: "Bill Details" },
            { key: "lines", label: "Lines", badge: bill?.items.length },
            { key: "history", label: "History" },
          ]}
        />
      }
      footer={
        bill ? (
          <>
            {isDraft ? <Button label="Finalise & Get Bill No" icon="checkmark-circle-outline" small variant="success" onPress={() => setConfirm("finalize")} /> : null}
            <Button label="Print" icon="print-outline" small variant="outline" onPress={() => void print(false)} />
            <Button label="PDF" icon="share-outline" small variant="outline" onPress={() => void print(true)} />
            {isDraft ? <Button label="Delete Draft" icon="trash-outline" small variant="danger" onPress={() => setConfirm("delete")} /> : null}
            {!isDraft && bill.billStatus !== "CANCELLED" ? <Button label="Cancel Bill" icon="close-circle-outline" small variant="danger" onPress={() => setCancelOpen(true)} /> : null}
          </>
        ) : undefined
      }
    >
      {loading ? <LoadingState /> : null}
      {error ? <ErrorState message={error} /> : null}
      {bill && !loading ? (
        <>
          {tab === "details" ? (
            <>
              <Section title={isSelling ? "Bill To" : "Vendor"}>
                <FieldGrid fields={isSelling ? DETAIL_SELLING : DETAIL_PURCHASE} value={bill} onChange={patch} disabled={!isDraft} />
              </Section>
              <Section title="Shipment">
                <InfoRow label="Booking No" value={bill.bookingNo} />
                <InfoRow label="Booking Date" value={formatDate(bill.bookingDate)} />
                <FieldGrid fields={DETAIL_SHIPMENT} value={bill} onChange={patch} disabled={!isDraft} />
              </Section>
              <Totals bill={bill} />
            </>
          ) : null}

          {tab === "lines" ? (
            <>
              <Section title="Charges">
                <RowsEditor<BillItem>
                  rows={bill.items}
                  onChange={(items) => patch({ items })}
                  fields={ITEM_FIELDS}
                  dynamicOptions={{ chargeType: chargeNames }}
                  readOnly={!isDraft}
                  singular="Line"
                  blank={() => ({ chargeType: "", noOfUnits: 1, ratePerUnit: 0, unit: "", currency: "INR", exchangeRate: 1, taxPct: 18, remarks: "", source: "MANUAL" })}
                  validate={(r) => (!`${r.chargeType || ""}`.trim() ? "Charge Type is required" : "")}
                  normalize={(r) => calcItem(r)}
                  title={(r) => r.chargeType || "Charge"}
                  lines={(r) => [
                    `${r.noOfUnits} × ${r.currency} ${formatMoney(r.ratePerUnit)}${r.currency !== "INR" ? ` @ ${r.exchangeRate}` : ""}`,
                    `Net ₹${formatMoney(r.netLc)} · Tax ${r.taxPct}% ₹${formatMoney(r.taxLc)} · Gross ₹${formatMoney(r.grossLc)}`,
                  ]}
                />
              </Section>
              <Totals bill={bill} />
            </>
          ) : null}

          {tab === "history" ? (
            history.length === 0 ? (
              <EmptyState title="No history yet" />
            ) : (
              history.map((h, i) => (
                <RecordCard
                  key={i}
                  title={`${h.action || "Change"}${h.field ? ` · ${h.field}` : ""}`}
                  subtitle={[h.changedBy || h.employeeName, formatDateTime(h.changedAt || h.createdAt)].filter(Boolean).join(" · ")}
                  lines={[h.description || h.note, h.oldValue !== undefined || h.newValue !== undefined ? `${h.oldValue ?? "—"} → ${h.newValue ?? "—"}` : null]}
                />
              ))
            )
          ) : null}
        </>
      ) : null}

      <ConfirmDialog
        visible={confirm !== null}
        title={confirm === "finalize" ? "Finalise bill" : "Delete draft"}
        message={confirm === "finalize" ? "Save this draft and give it a bill number? A final bill can no longer be edited." : "Delete this draft bill?"}
        confirmLabel={confirm === "finalize" ? "Finalise" : "Delete"}
        busy={busy}
        onCancel={() => setConfirm(null)}
        onConfirm={() => void (confirm === "finalize" ? finalize() : remove())}
      />
      <FormModal visible={cancelOpen} title="Cancel Bill" onClose={() => setCancelOpen(false)} actionLabel="Cancel Bill" onAction={() => void cancel()} busy={busy}>
        <TextField label="Reason" required multiline value={cancelReason} onChangeText={setCancelReason} />
      </FormModal>
    </FormModal>
  );
}

function Totals({ bill }: { bill: Bill }) {
  const g = (bill as any).gstSplit || {};
  return (
    <Section title="Totals (INR)">
      <InfoRow label="Net" value={formatMoney(bill.netAmount)} />
      <InfoRow label="GST" value={`${formatMoney(bill.gstAmount)}  (CGST ${formatMoney(g.cgst)} · SGST ${formatMoney(g.sgst)} · IGST ${formatMoney(g.igst)})`} />
      <InfoRow label="Total" value={formatMoney(bill.totalAmount)} />
      {(bill as any).foreignCurr1 ? <InfoRow label="Foreign" value={`${(bill as any).foreignCurr1} ${formatMoney((bill as any).foreignAmount1)}${(bill as any).foreignCurr2 ? ` · ${(bill as any).foreignCurr2} ${formatMoney((bill as any).foreignAmount2)}` : ""}`} /> : null}
      <InfoRow label="TDS (est.)" value={formatMoney((bill as any).estimateTdsAmount)} />
      <InfoRow label="In Words" value={bill.amountInWords} />
    </Section>
  );
}
