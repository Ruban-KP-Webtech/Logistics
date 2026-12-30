// export.component.html #bookingModal. Tabs on mobile:
//   Main (header + vessel) · Parties · Shipment · Containers · Invoice / SB ·
//   Description & BL · Docs · Rate · Remarks · History
// Rate (charge sets, purchase bills, vouchers) and Transport are shown
// read-only; everything is posted back intact on save.

import { errorMessage, fileUrl } from "@/api/client";
import { getAllCompanies, type Company } from "@/api/companies";
import {
  blFromBooking,
  blankBooking,
  getBooking,
  getBookingHistory,
  getVessels,
  logView,
  newBillFromBooking,
  portModeFor,
  saveBooking,
  uploadBookingFile,
  validateBooking,
  type Booking,
} from "@/api/exports";
import { CONTAINER_TYPES } from "@/api/masters";
import FieldGrid, { type FieldDef } from "@/components/exports/FieldGrid";
import RowsEditor from "@/components/exports/RowsEditor";
import {
  BOOKING_BL,
  BOOKING_DESCRIPTION,
  BOOKING_HEADER,
  BOOKING_PARTIES,
  BOOKING_REMARKS,
  BOOKING_SHIPMENT,
  BOOKING_STUFFING,
  BOOKING_TRANSPORT,
  BOOKING_VESSEL,
  CONTAINER_FIELDS,
  INVOICE_FIELDS,
  SB_FIELDS,
} from "@/components/exports/bookingConfig";
import { Button, EmptyState, ErrorState, FormModal, IconButton, InfoRow, LoadingState, RecordCard, Section, SegmentedTabs, StatusPill } from "@/components/ui/kit";
import { TextField } from "@/components/ui/fields";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { pickAnyFiles } from "@/lib/upload";
import { useMasters } from "@/lib/useMasters";
import { useAuthStore } from "@/store/authStore";
import { toast } from "@/store/toastStore";
import { fullName } from "@/api/admin";
import * as WebBrowser from "expo-web-browser";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Text } from "react-native";

type Tab = "main" | "parties" | "shipment" | "containers" | "invoices" | "docsbl" | "files" | "rate" | "remarks" | "history";

const TABS: { key: Tab; label: string }[] = [
  { key: "main", label: "Main" },
  { key: "parties", label: "Parties" },
  { key: "shipment", label: "Shipment" },
  { key: "containers", label: "Container" },
  { key: "invoices", label: "Invoice / SB" },
  { key: "docsbl", label: "Description & BL" },
  { key: "files", label: "Docs" },
  { key: "rate", label: "Rate" },
  { key: "remarks", label: "Remarks" },
  { key: "history", label: "History" },
];

const withPortMode = (fields: FieldDef[], shipmentType?: string) =>
  fields.map((f) => (f.type === "port" ? { ...f, portMode: portModeFor(shipmentType) } : f));

export default function BookingFormModal(props: {
  visible: boolean;
  bookingId: number | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { visible, bookingId, onClose, onChanged } = props;
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const { masters } = useMasters();
  const [tab, setTab] = useState<Tab>("main");
  const [b, setB] = useState<Booking>(blankBooking());
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [vessels, setVessels] = useState<string[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [uploading, setUploading] = useState(false);
  const [docTab, setDocTab] = useState<"INTERNAL" | "CUSTOMER">("INTERNAL");

  const me = fullName(user as any) || "ADMIN";

  useEffect(() => {
    if (!visible) return;
    setTab("main");
    setHistory([]);
    setLoadError(null);
    getAllCompanies().then(setCompanies).catch(() => setCompanies([]));
    getVessels()
      .then((vs) => setVessels(vs.map((v) => v.vesselName).filter(Boolean)))
      .catch(() => setVessels([]));
    if (!bookingId) {
      setB({ ...blankBooking(), bookingDate: new Date().toISOString().slice(0, 10) });
      return;
    }
    setLoading(true);
    getBooking(bookingId)
      .then((data) => {
        setB(data);
        logView("EXP_BOOKING", bookingId, "VIEW");
      })
      .catch((e) => setLoadError(errorMessage(e, "Could not load booking")))
      .finally(() => setLoading(false));
  }, [visible, bookingId]);

  useEffect(() => {
    if (tab !== "history" || !b.id) return;
    setHistoryError(null);
    getBookingHistory(b.id)
      .then(setHistory)
      .catch((e) => setHistoryError(errorMessage(e, "Could not load history")));
  }, [tab, b.id]);

  const patch = (p: Partial<Booking>) => setB((x) => ({ ...x, ...p }));
  const cancelled = b.bookingStatus === "CANCELLED";

  /** Branch pickers list the picked company's cities. */
  const branchesOf = (name?: string) => {
    const co = companies.find((c) => c.companyName === name);
    return (co?.branches || []).map((br) => br.city).filter(Boolean) as string[];
  };

  const dyn = useMemo(
    () => ({
      salesContact: masters.salesContacts,
      customerCare: masters.salesContacts,
      shipperBranch: branchesOf(b.shipper),
      consigneeBranch: branchesOf(b.consignee),
      linerBranch: branchesOf(b.liner),
      coloaderBranch: branchesOf(b.coloader),
      vesselName: vessels,
      cargoType: masters.cargoTypes,
      packageDetails: masters.packageDetails,
      packageType: masters.packageTypes,
      contType: CONTAINER_TYPES,
      shipmentTerms: masters.shipmentTerms,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [masters, vessels, companies, b.shipper, b.consignee, b.liner, b.coloader],
  );

  const save = async (after?: (saved: Booking) => void) => {
    const err = validateBooking(b);
    if (err) {
      toast.error(err);
      return;
    }
    setSaving(true);
    try {
      const res = await saveBooking(b);
      const saved = { ...b, ...(res.data?.id ? { id: res.data.id, bookingNo: res.data.bookingNo ?? b.bookingNo } : {}) };
      setB(saved);
      onChanged();
      if (after) {
        after(saved);
        return;
      }
      toast.success(b.id ? "Updated Successfully..!" : "Created Successfully..!");
      onClose();
    } catch (e) {
      toast.error(errorMessage(e, "Something went wrong"));
    } finally {
      setSaving(false);
    }
  };

  /** Create Bill: save quietly, then one selling bill from the booking. */
  const createBill = () =>
    save(async (saved) => {
      try {
        const r = await newBillFromBooking(saved.id!);
        toast.success(r.message || "Bill created");
        onClose();
        router.push("/more/bills");
      } catch (e) {
        toast.error(errorMessage(e, "Could not create the bill"));
      }
    });

  const createBl = () =>
    save(async (saved) => {
      try {
        const r = await blFromBooking(saved.id!);
        toast.success(r.message || "BL created");
        onClose();
        router.push("/more/bls");
      } catch (e) {
        toast.error(errorMessage(e, "Could not create the BL"));
      }
    });

  const confirmCancel = () => {
    if (!cancelReason.trim()) {
      toast.error("Enter the reason for cancelling");
      return;
    }
    patch({ bookingStatus: "CANCELLED", cancelReason: cancelReason.trim(), cancelledAt: new Date().toISOString(), cancelledBy: me });
    setCancelOpen(false);
    toast.success("Booking marked as cancelled — tap Save to save");
  };

  const uploadDocs = async () => {
    try {
      const files = await pickAnyFiles();
      if (!files.length) return;
      setUploading(true);
      const key = docTab === "INTERNAL" ? "internalDocs" : "customerDocs";
      const added: any[] = [];
      for (const f of files) {
        try {
          const r = await uploadBookingFile(b.id, f, docTab);
          const info = r.data ?? {};
          added.push({
            fileName: info.fileName ?? f.name,
            filePath: info.filePath,
            attachmentType: "",
            createdBy: info.uploadedBy || me,
            createdDate: new Date().toISOString().slice(0, 10),
          });
        } catch (e) {
          toast.error(`${f.name}: ${errorMessage(e, "Upload failed")}`);
        }
      }
      if (added.length) {
        setB((x) => ({ ...x, [key]: [...(x[key] || []), ...added] }));
        toast.success(`${added.length} file(s) uploaded — tap Save to keep them on the booking`);
      }
    } finally {
      setUploading(false);
    }
  };

  const docs: any[] = (docTab === "INTERNAL" ? b.internalDocs : b.customerDocs) || [];

  return (
    <FormModal
      visible={visible}
      title={b.id ? b.bookingNo || "Booking" : "New Booking"}
      subtitle={b.bookingParty || undefined}
      onClose={onClose}
      actionLabel="Save"
      onAction={() => void save()}
      busy={saving}
      actionDisabled={loading || !!loadError}
      tabs={<SegmentedTabs<Tab> value={tab} onChange={setTab} tabs={TABS} />}
      footer={
        b.id && !loading ? (
          <>
            <Button label="Create Bill" icon="cash-outline" small variant="success" onPress={() => void createBill()} disabled={cancelled} />
            <Button label="Bill Of Lading" icon="document-text-outline" small variant="outline" onPress={() => void createBl()} disabled={cancelled} />
            <Button label="Cancel Booking" icon="close-circle-outline" small variant="danger" onPress={() => setCancelOpen(true)} disabled={cancelled} />
          </>
        ) : undefined
      }
    >
      {loading ? <LoadingState /> : null}
      {loadError ? <ErrorState message={loadError} /> : null}
      {!loading && !loadError ? (
        <>
          {cancelled ? (
            <Section>
              <StatusPill label="CANCELLED" tone="red" />
              <Text style={{ marginTop: 6 }}>Reason: {b.cancelReason || "—"}</Text>
              <Text style={{ color: "#6b7280" }}>{[b.cancelledBy, b.cancelledAt ? formatDateTime(b.cancelledAt) : null].filter(Boolean).join(" · ")}</Text>
            </Section>
          ) : null}

          {tab === "main" ? (
            <>
              <Section title="Booking">
                <FieldGrid fields={withPortMode(BOOKING_HEADER, b.shipmentType)} value={b} onChange={patch} dynamicOptions={dyn} />
              </Section>
              <Section title="Vessel / Voyage">
                <FieldGrid fields={BOOKING_VESSEL} value={b} onChange={patch} dynamicOptions={dyn} />
              </Section>
            </>
          ) : null}

          {tab === "parties" ? (
            <Section title="Involved Parties">
              <FieldGrid fields={BOOKING_PARTIES} value={b} onChange={patch} dynamicOptions={dyn} />
            </Section>
          ) : null}

          {tab === "shipment" ? (
            <>
              <Section title="Shipment Details">
                <FieldGrid fields={BOOKING_SHIPMENT} value={b} onChange={patch} dynamicOptions={dyn} />
              </Section>
              <Section title="Transport / Trans-shipment">
                <FieldGrid fields={BOOKING_TRANSPORT} value={b} onChange={patch} />
                {(b.transports || []).map((t: any, i: number) => (
                  <RecordCard key={i} title={`${t.vehicleNo || "Vehicle"} · ${t.transporterName || ""}`} lines={[`${t.tripFrom || ""} → ${t.tripTo || ""}`, t.startDateTime ? `Start ${formatDateTime(t.startDateTime)}` : null]} />
                ))}
                {(b.transShipments || []).map((t: any, i: number) => (
                  <RecordCard key={`ts${i}`} title={`${t.from || ""} → ${t.to || ""}`} lines={[[t.vessel, t.voyage].filter(Boolean).join(" / "), `ETD ${formatDate(t.etd)} · ETA ${formatDate(t.eta)}`]} />
                ))}
              </Section>
            </>
          ) : null}

          {tab === "containers" ? (
            <>
              <Section title={`Containers (${(b.containers || []).length})`}>
                <RowsEditor
                  rows={b.containers || []}
                  onChange={(rows) => patch({ containers: rows })}
                  fields={CONTAINER_FIELDS}
                  dynamicOptions={dyn}
                  singular="Container"
                  blank={() => ({
                    ownership: "LEASED", contNo: "", contType: "", noOfPkg: b.noOfPackages || "", packageType: b.packageType || "",
                    grossWt: "", netWt: "", volumeCbm: "", linerSealNo: "", customSealNo: "", exciseSealNo: "", vgmWeight: "",
                    sbNo: "", invoiceNo: "", stuffingDate: "", goodsDescription: "",
                    otSealNo: "", docNoOfPkgs: "", docGrossWt: "", docNetWt: "", docVolume: "",
                  })}
                  validate={(r, i, all) => {
                    const no = `${r.contNo ?? ""}`.trim().toUpperCase();
                    if (no && all.some((x, n) => n !== i && `${x.contNo ?? ""}`.trim().toUpperCase() === no)) return "Container No already added";
                    return "";
                  }}
                  title={(r) => `${r.contNo || "Container"} · ${r.contType || ""}`}
                  lines={(r) => [
                    [r.linerSealNo, r.customSealNo].filter(Boolean).join(" / ") || null,
                    `Pkgs ${r.noOfPkg || "—"} · Gross ${r.grossWt || "—"} · VGM ${r.vgmWeight || "—"}`,
                  ]}
                />
              </Section>
              <Section title="Stuffing">
                <FieldGrid fields={BOOKING_STUFFING} value={b} onChange={patch} />
              </Section>
            </>
          ) : null}

          {tab === "invoices" ? (
            <>
              <Section title={`Commercial Invoices (${(b.invoices || []).length})`}>
                <RowsEditor
                  rows={b.invoices || []}
                  onChange={(rows) => {
                    const list = rows.map((x, i) => ({ ...x, slNo: i + 1 }));
                    // syncBookingInvoiceNo(): booking.invoiceNo = comma list
                    patch({ invoices: list, invoiceNo: list.map((x) => x.invNo).filter(Boolean).join(", ") });
                  }}
                  fields={INVOICE_FIELDS}
                  dynamicOptions={dyn}
                  singular="Invoice"
                  blank={() => ({
                    slNo: (b.invoices || []).length + 1, invNo: "", invDate: new Date().toISOString().slice(0, 10),
                    invoiceValue: 0, invCurrency: "", exchangeRate: 0, localValue: 0, shipmentTerms: b.natureOfContract || "",
                    quantity: "", packages: b.noOfPackages || "", grossWt: b.grossWt || "", netWt: b.netWt || "", chargeWt: "",
                    goodsDesc: b.goodsDescription || b.commodity || "", marksAndNos: b.marksAndNos || "",
                    invTo: b.consignee || "", invStatus: "DRAFT_BILL",
                  })}
                  validate={(v, i, all) => {
                    if (!`${v.invNo ?? ""}`.trim()) return "Invoice No is required";
                    if (!v.invDate) return "Invoice Date is required";
                    if (!v.invCurrency) return "Select Currency";
                    if (all.some((x, n) => n !== i && `${x.invNo}`.trim().toLowerCase() === `${v.invNo}`.trim().toLowerCase())) return "Invoice No already added";
                    return "";
                  }}
                  normalize={(v) => {
                    const ex = `${v.invCurrency}`.toUpperCase() === "INR" ? 1 : +v.exchangeRate || 0;
                    return { ...v, invNo: `${v.invNo}`.trim(), localValue: +((+v.invoiceValue || 0) * ex).toFixed(2), grossTotal: v.invoiceValue };
                  }}
                  title={(r) => `${r.invNo || "Invoice"} · ${formatDate(r.invDate)}`}
                  lines={(r) => [`${r.invCurrency || ""} ${formatMoney(r.invoiceValue)} @ ${r.exchangeRate || 1} = ₹${formatMoney(r.localValue)}`, r.shipmentTerms]}
                />
              </Section>
              <Section title={`Shipping Bills (${(b.shippingBills || []).length})`}>
                <RowsEditor
                  rows={b.shippingBills || []}
                  onChange={(rows) => patch({ shippingBills: rows })}
                  fields={SB_FIELDS}
                  singular="Shipping Bill"
                  blank={() => ({
                    sbNo: "", sbDate: "", fobValue: "", fobCurrency: "INR", chaName: b.customHouseAgent || "",
                    shipperName: b.shipper || "", consigneeName: b.consignee || "", commodity: b.commodity || "",
                    containerFreightStation: b.containerFreightStation || "", egmNo: "", movementDate: "",
                    drawbackAmount: "", examineDate: "", clearanceDate: "", areStatus: false, fcr: false,
                  })}
                  title={(r) => `SB ${r.sbNo || "—"} · ${formatDate(r.sbDate)}`}
                  lines={(r) => [`FOB ${r.fobCurrency || ""} ${formatMoney(r.fobValue)}`, r.egmNo ? `EGM ${r.egmNo}` : null]}
                />
              </Section>
            </>
          ) : null}

          {tab === "docsbl" ? (
            <>
              <Section title="Description">
                <FieldGrid fields={BOOKING_DESCRIPTION} value={b} onChange={patch} />
              </Section>
              <Section title="BL">
                <FieldGrid fields={BOOKING_BL} value={b} onChange={patch} />
              </Section>
            </>
          ) : null}

          {tab === "files" ? (
            <Section
              title="Documents"
              right={<Button label={uploading ? "Uploading…" : "Upload"} icon="cloud-upload-outline" small onPress={() => void uploadDocs()} disabled={uploading} />}
            >
              <SegmentedTabs
                value={docTab}
                onChange={setDocTab}
                tabs={[
                  { key: "INTERNAL", label: "Internal Docs", badge: (b.internalDocs || []).length },
                  { key: "CUSTOMER", label: "Customer Docs", badge: (b.customerDocs || []).length },
                ]}
              />
              {docs.length === 0 ? <EmptyState title="No documents" /> : null}
              {docs.map((d, i) => (
                <RecordCard
                  key={i}
                  title={d.fileName || "Document"}
                  lines={[[d.attachmentType, d.createdBy, d.createdDate ? formatDate(d.createdDate) : null].filter(Boolean).join(" · ")]}
                  onPress={() => (d.filePath ? void WebBrowser.openBrowserAsync(fileUrl(d.filePath)) : undefined)}
                  right={
                    <IconButton
                      icon="trash-outline"
                      color="#dc3545"
                      label="Remove document"
                      onPress={() => {
                        const key = docTab === "INTERNAL" ? "internalDocs" : "customerDocs";
                        setB((x) => ({ ...x, [key]: (x[key] || []).filter((_: any, n: number) => n !== i) }));
                      }}
                    />
                  }
                />
              ))}
            </Section>
          ) : null}

          {tab === "rate" ? <RateView b={b} /> : null}

          {tab === "remarks" ? (
            <Section title="Remarks">
              <FieldGrid fields={BOOKING_REMARKS} value={b} onChange={patch} />
            </Section>
          ) : null}

          {tab === "history" ? (
            !b.id ? (
              <EmptyState title="Save the booking first" />
            ) : (
              <>
                {historyError ? <ErrorState message={historyError} /> : null}
                {history.length === 0 && !historyError ? <EmptyState title="No history yet" /> : null}
                {history.map((h, i) => (
                  <RecordCard
                    key={i}
                    title={`${h.action || h.type || "Change"}${h.field ? ` · ${h.field}` : ""}`}
                    subtitle={[h.changedBy || h.employeeName || h.user, formatDateTime(h.changedAt || h.createdAt)].filter(Boolean).join(" · ")}
                    lines={[h.description || h.note, h.oldValue !== undefined || h.newValue !== undefined ? `${h.oldValue ?? "—"} → ${h.newValue ?? "—"}` : null]}
                  />
                ))}
              </>
            )
          ) : null}
        </>
      ) : null}

      <FormModal
        visible={cancelOpen}
        title="Cancel Booking"
        onClose={() => setCancelOpen(false)}
        actionLabel="OK"
        onAction={confirmCancel}
      >
        <TextField label="Reason" required multiline value={cancelReason} onChangeText={setCancelReason} />
      </FormModal>
    </FormModal>
  );
}

/** Rate tab, read-only: FFR / CHA selling, purchase and provisional charges. */
function RateView({ b }: { b: Booking }) {
  const sets = b.chargeSets || {};
  const groups: { title: string; rows: any[] }[] = [];
  ["FFR", "CHA"].forEach((p) =>
    ["SELLING", "PURCHASE", "PROVISIONAL"].forEach((t) => {
      const rows = sets[p]?.[t] || [];
      if (rows.length) groups.push({ title: `${p} · ${t}`, rows });
    }),
  );
  return (
    <>
      <Text style={{ color: "#6b7280", marginBottom: 8 }}>Charges are edited on the web (Rate tab). They are kept as they are when you save here.</Text>
      {groups.length === 0 ? <EmptyState title="No charges" /> : null}
      {groups.map((g) => {
        const total = g.rows.reduce((s, c) => s + (+c.total || +c.netAmt || 0), 0);
        return (
          <Section key={g.title} title={`${g.title} (${g.rows.length})`}>
            {g.rows.map((c, i) => (
              <InfoRow
                key={i}
                label={c.chargeType || c.chargeName || `Line ${i + 1}`}
                value={`${c.noOfUnits ?? 1} × ${c.currency ?? ""} ${formatMoney(c.ratePerUnit)} = ₹${formatMoney(c.total ?? c.netAmt)}${c.billStatus ? ` · ${c.billStatus}` : ""}`}
              />
            ))}
            <InfoRow label="Total" value={`₹ ${formatMoney(total)}`} />
          </Section>
        );
      })}
      {(b.purchaseBills || []).length ? (
        <Section title={`Purchase Bills (${b.purchaseBills.length})`}>
          {b.purchaseBills.map((p: any, i: number) => (
            <InfoRow key={i} label={p.invNo || p.purchaseNo || `Bill ${i + 1}`} value={[p.payableTo, p.status, formatDate(p.invoiceDate)].filter(Boolean).join(" · ")} />
          ))}
        </Section>
      ) : null}
      {(b.vouchers || []).length ? (
        <Section title={`Vouchers (${b.vouchers.length})`}>
          {b.vouchers.map((v: any, i: number) => (
            <InfoRow key={i} label={v.voucherRef || `Voucher ${i + 1}`} value={`${v.payableTo || ""} · ${formatMoney((+v.rate || 0) * (+v.noOfUnits || 1))}`} />
          ))}
        </Section>
      ) : null}
    </>
  );
}
