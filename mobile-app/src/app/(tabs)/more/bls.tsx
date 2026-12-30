// pages/export-module/exp-bill-landing (Bill of Lading — one per booking)
import { errorMessage } from "@/api/client";
import {
  BL_FORMATS,
  BL_PACKAGE_TYPES,
  BL_PARTIES,
  BL_STATUSES,
  BL_TEXT_LIMIT,
  BL_TYPES,
  FREIGHT_PAYABLE_AT,
  RELEASE_TYPES,
  confirmBl,
  deleteBl,
  fetchBls,
  getBl,
  getBlHistory,
  getVessels,
  logView,
  normalizeBl,
  refreshBlFromBooking,
  revertBl,
  saveBl,
  validateBl,
  type Bl,
  type BlFilters,
} from "@/api/exports";
import { CURRENCIES, typeLabel } from "@/api/masters";
import FieldGrid, { type FieldDef } from "@/components/exports/FieldGrid";
import RowsEditor from "@/components/exports/RowsEditor";
import Guard from "@/components/shared/Guard";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import ListScreen from "@/components/ui/ListScreen";
import { Button, EmptyState, ErrorState, FilterSheet, FormModal, LoadingState, RecordCard, Section, SegmentedTabs, toneFor } from "@/components/ui/kit";
import { CheckboxField, TextField } from "@/components/ui/fields";

import { formatDate, formatDateTime } from "@/lib/format";
import { blHtml, printHtml, shareHtmlAsPdf } from "@/lib/print";
import { countFilters, usePagedList } from "@/lib/usePagedList";
import { useDebounce } from "@/lib/useDebounce";
import { toast } from "@/store/toastStore";
import { useEffect, useState } from "react";
import { Text } from "react-native";

const STATUS_CHIPS: { label: string; value: string }[] = [{ label: "All", value: "" }, ...BL_STATUSES.map((s) => ({ label: s.label, value: s.key }))];

const BL_MAIN: FieldDef[] = [
  { key: "blNo", label: "BL No", type: "text", upper: true },
  { key: "blType", label: "BL Type", type: "select", options: BL_TYPES },
  { key: "blFormat", label: "BL Format", type: "select", options: BL_FORMATS },
  { key: "blRef", label: "BL Ref", type: "text" },
  { key: "blIssuerInternal", label: "Issued by us", type: "checkbox" },
  { key: "blIssuer", label: "BL Issuer", type: "company" },
  { key: "dateOfIssue", label: "Date Of Issue", type: "date" },
  { key: "placeOfIssue", label: "Place Of Issue", type: "text", upper: true },
  { key: "placeOfReceipt", label: "Place Of Receipt", type: "text", upper: true },
  { key: "portOfLoading", label: "Port Of Loading", type: "port" },
  { key: "portOfDischarge", label: "Port Of Discharge", type: "port" },
  { key: "placeOfDelivery", label: "Place Of Delivery", type: "text", upper: true },
  { key: "finalDestination", label: "Final Destination", type: "text", upper: true },
  { key: "vessel", label: "Vessel", type: "picker", upper: true },
  { key: "voyageNo", label: "Voyage No", type: "text", upper: true },
  { key: "shipmentTerm", label: "Shipment Term", type: "text" },
  { key: "countryOfOrigin", label: "Country Of Origin", type: "text", upper: true },
  { key: "freight", label: "Freight", type: "select", options: ["PREPAID", "COLLECT"] },
  { key: "freightText", label: "Freight Text", type: "text" },
  { key: "freightPayable", label: "Freight Payable At", type: "select", options: FREIGHT_PAYABLE_AT },
  { key: "chargesTotal", label: "Charges Total", type: "number" },
  { key: "chargesCurrency", label: "Charges Currency", type: "select", options: CURRENCIES },
  { key: "noOfOriginals", label: "No Of Originals", type: "number" },
  { key: "copies", label: "Copies", type: "number" },
  { key: "releaseType", label: "Release Type", type: "select", options: RELEASE_TYPES },
  { key: "shippedOnBoard", label: "Shipped On Board", type: "checkbox" },
  { key: "shippedOnBoardDate", label: "Shipped On Board Date", type: "date" },
  { key: "invoiceNo", label: "Invoice No", type: "text" },
  { key: "invoiceDate", label: "Invoice Date", type: "date" },
  { key: "sbNo", label: "SB No", type: "text" },
  { key: "sbDate", label: "SB Date", type: "date" },
  { key: "iecCode", label: "IEC Code", type: "text" },
  { key: "poNo", label: "PO No", type: "text" },
  { key: "originalSeal", label: "Seal Clause 1", type: "textarea" },
  { key: "additionalSeal", label: "Seal Clause 2", type: "textarea" },
  { key: "otherSeal", label: "Seal Clause 3", type: "textarea" },
];

const BL_CARGO: FieldDef[] = [
  { key: "noOfPackages", label: "No Of Packages", type: "number" },
  { key: "packageType", label: "Package Type", type: "select", options: BL_PACKAGE_TYPES },
  { key: "grossWt", label: "Gross Wt", type: "number" },
  { key: "netWt", label: "Net Wt", type: "number" },
  { key: "volumeCbm", label: "Volume (CBM)", type: "number" },
  { key: "noOfContainer", label: "No Of Container", type: "text" },
  { key: "totalShipmentDesc", label: "Total Shipment (words)", type: "text" },
  { key: "marksAndNos", label: `Marks & Nos (max ${BL_TEXT_LIMIT})`, type: "textarea" },
  { key: "description", label: `Description (max ${BL_TEXT_LIMIT})`, type: "textarea" },
  { key: "containerInfo", label: "Container Info", type: "textarea" },
];

const CONT_FIELDS: FieldDef[] = [
  { key: "contNo", label: "Container No", type: "text", upper: true },
  { key: "contType", label: "Container Type", type: "text", upper: true },
  { key: "linerSealNo", label: "Liner Seal No", type: "text", upper: true },
  { key: "customSealNo", label: "Custom Seal No", type: "text", upper: true },
  { key: "otSealNo", label: "OT Seal No", type: "text", upper: true },
  { key: "docNoOfPkgs", label: "Doc No Of Pkgs", type: "number" },
  { key: "docGrossWt", label: "Doc Gross Wt", type: "number" },
  { key: "docNetWt", label: "Doc Net Wt", type: "number" },
  { key: "docVolume", label: "Doc Volume", type: "number" },
];

const CHARGE_FIELDS: FieldDef[] = [
  { key: "chargeDesc", label: "Charge Description", type: "text" },
  { key: "amount", label: "Amount", type: "number" },
];

export default function BlsScreen() {
  return (
    <Guard module="exp-bill-of-lading">
      <Bls />
    </Guard>
  );
}

function Bls() {
  const [search, setSearch] = useState("");
  const q = useDebounce(search, 400);
  const [status, setStatus] = useState("");
  const [filters, setFilters] = useState<Omit<BlFilters, "blNo" | "blStatus">>({});
  const [draft, setDraft] = useState<Omit<BlFilters, "blNo" | "blStatus">>({});
  const [showFilters, setShowFilters] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);

  const list = usePagedList<Bl>(
    (page, limit) => fetchBls(page, limit, { ...filters, blNo: q, blStatus: status ? [status] : [] }),
    [q, status, filters],
  );

  return (
    <>
      <ListScreen<Bl, string>
        list={list}
        search={search}
        onSearch={setSearch}
        searchPlaceholder="Search BL no"
        chips={{ options: STATUS_CHIPS, value: status, onChange: setStatus }}
        onFilterPress={() => {
          setDraft(filters);
          setShowFilters(true);
        }}
        filterCount={countFilters(filters)}
        emptyTitle="No bills of lading"
        emptyHint="A BL is created from a booking (Bill Of Lading)."
        keyOf={(b, i) => String(b.id ?? i)}
        renderItem={(b) => (
          <RecordCard
            title={`${b.blNo || "Draft BL"} · ${b.blType || ""}`}
            subtitle={[b.parties?.shipper?.name ?? b.shipper, b.parties?.consignee?.name ?? b.consignee].filter(Boolean).join(" → ")}
            status={{ label: BL_STATUSES.find((s) => s.key === b.blStatus)?.label ?? b.blStatus ?? "", tone: toneFor(b.blStatus) }}
            lines={[
              [b.bookingNo, typeLabel(b.shipmentType), formatDate(b.dateOfIssue)].filter(Boolean).join(" · "),
              [b.vessel, b.voyageNo].filter(Boolean).join(" / ") || null,
              [b.portOfLoading, b.portOfDischarge].filter(Boolean).join(" → ") || null,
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
        <TextField label="Booking No" value={draft.bookingNo ?? ""} onChangeText={(v) => setDraft((x) => ({ ...x, bookingNo: v }))} autoCapitalize="characters" />
        <TextField label="Shipper" value={draft.shipper ?? ""} onChangeText={(v) => setDraft((x) => ({ ...x, shipper: v }))} />
        <TextField label="Consignee" value={draft.consignee ?? ""} onChangeText={(v) => setDraft((x) => ({ ...x, consignee: v }))} />
        <TextField label="Vessel" value={draft.vessel ?? ""} onChangeText={(v) => setDraft((x) => ({ ...x, vessel: v }))} />
      </FilterSheet>

      <BlModal id={openId} onClose={() => setOpenId(null)} onChanged={() => void list.refresh()} />
    </>
  );
}

function BlModal({ id, onClose, onChanged }: { id: number | null; onClose: () => void; onChanged: () => void }) {
  const [tab, setTab] = useState<"main" | "parties" | "containers" | "description" | "history">("main");
  const [bl, setBl] = useState<Bl | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [vessels, setVessels] = useState<string[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [confirm, setConfirm] = useState<"confirm" | "refresh" | "delete" | null>(null);
  const [revertOpen, setRevertOpen] = useState(false);
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (!id) return;
    setTab("main");
    setError(null);
    setLoading(true);
    getBl(id)
      .then((b) => {
        setBl(b);
        logView("EXP_BL", id, "VIEW");
      })
      .catch((e) => setError(errorMessage(e, "Could not open BL")))
      .finally(() => setLoading(false));
    getVessels()
      .then((vs) => setVessels(vs.map((v) => v.vesselName)))
      .catch(() => setVessels([]));
  }, [id]);

  useEffect(() => {
    if (tab === "history" && bl?.id) getBlHistory(bl.id).then(setHistory).catch(() => setHistory([]));
  }, [tab, bl?.id]);

  const isDraft = bl?.blStatus === "DRAFT_BL";
  const patch = (p: Record<string, any>) => setBl((b) => (b ? { ...b, ...p } : b));
  const setParty = (key: string, p: Record<string, any>) =>
    setBl((b) => {
      if (!b) return b;
      const parties = { ...b.parties, [key]: { ...(b.parties[key] || {}), ...p } };
      if (b.notifySameAsConsignee && key === "consignee") parties.notify1 = { ...parties.consignee };
      return { ...b, parties };
    });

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

  const update = (after?: () => Promise<void>) =>
    run(async () => {
      if (!bl || !isDraft) return;
      const err = validateBl(bl);
      if (err) {
        toast.error(err);
        return;
      }
      const r = await saveBl(bl);
      if (r.data) setBl(normalizeBl(r.data));
      onChanged();
      if (after) await after();
      else toast.success("BL updated");
    });

  const doConfirm = () =>
    update(async () => {
      setConfirm(null);
      const r = await confirmBl(bl!.id);
      if (r.data) setBl(normalizeBl(r.data));
      toast.success(r.message || "BL confirmed");
      onChanged();
    });

  const doRefresh = () =>
    run(async () => {
      setConfirm(null);
      const r = await refreshBlFromBooking(bl!.id);
      if (r.data) setBl(normalizeBl(r.data));
      toast.success(r.message || "Refreshed from booking");
    });

  const doDelete = () =>
    run(async () => {
      const r = await deleteBl(bl!.id);
      toast.success(r.message || "Draft deleted");
      setConfirm(null);
      onChanged();
      onClose();
    });

  const doRevert = () =>
    run(async () => {
      if (!reason.trim()) {
        toast.error("Enter the reason");
        return;
      }
      const r = await revertBl(bl!.id, reason.trim());
      if (r.data) setBl(normalizeBl(r.data));
      setRevertOpen(false);
      setReason("");
      toast.success(r.message || "Reverted to draft");
      onChanged();
    });

  const print = (share: boolean) =>
    run(async () => {
      if (!bl) return;
      logView("EXP_BL", bl.id, "PREVIEW", bl.blFormat);
      const html = blHtml(bl);
      if (share) await shareHtmlAsPdf(html, `BL ${bl.blNo ?? ""}`);
      else await printHtml(html);
    });

  return (
    <FormModal
      visible={id !== null}
      title={bl ? bl.blNo || "Draft BL" : "Bill of Lading"}
      subtitle={bl ? `${bl.bookingNo ?? ""} · ${BL_STATUSES.find((s) => s.key === bl.blStatus)?.label ?? ""}` : undefined}
      onClose={onClose}
      actionLabel={isDraft ? "Update" : undefined}
      onAction={() => void update()}
      busy={busy}
      tabs={
        <SegmentedTabs
          value={tab}
          onChange={setTab}
          tabs={[
            { key: "main", label: "BL Main" },
            { key: "parties", label: "Parties" },
            { key: "containers", label: "Container", badge: bl?.containers?.length },
            { key: "description", label: "BL Description" },
            { key: "history", label: "History" },
          ]}
        />
      }
      footer={
        bl ? (
          <>
            <Button label="Preview" icon="print-outline" small variant="outline" onPress={() => void print(false)} />
            <Button label="PDF" icon="share-outline" small variant="outline" onPress={() => void print(true)} />
            {isDraft ? (
              <>
                <Button label="Confirm" icon="checkmark-circle-outline" small variant="success" onPress={() => setConfirm("confirm")} />
                <Button label="Refresh from Booking" icon="refresh" small variant="outline" onPress={() => setConfirm("refresh")} />
                <Button label="Delete Draft" icon="trash-outline" small variant="danger" onPress={() => setConfirm("delete")} />
              </>
            ) : (
              <Button label="Revert to Draft" icon="arrow-undo-outline" small variant="danger" onPress={() => setRevertOpen(true)} />
            )}
          </>
        ) : undefined
      }
    >
      {loading ? <LoadingState /> : null}
      {error ? <ErrorState message={error} /> : null}
      {bl && !loading ? (
        <>
          {!isDraft ? <Text style={{ color: "#6b7280", marginBottom: 8 }}>This BL is confirmed. Revert it to draft to make changes.</Text> : null}
          {tab === "main" ? (
            <Section title="BL Main">
              <FieldGrid fields={BL_MAIN} value={bl} onChange={patch} disabled={!isDraft} dynamicOptions={{ vessel: vessels }} />
            </Section>
          ) : null}

          {tab === "parties" ? (
            <>
              <CheckboxField label="Consignee To Order" value={!!bl.consigneeToOrder} onChange={(v) => isDraft && patch({ consigneeToOrder: v })} />
              <CheckboxField
                label="Notify same as consignee"
                value={!!bl.notifySameAsConsignee}
                onChange={(v) => isDraft && setBl((b) => (b ? { ...b, notifySameAsConsignee: v, parties: v ? { ...b.parties, notify1: { ...b.parties.consignee } } : b.parties } : b))}
              />
              {BL_PARTIES.map((p) => (
                <Section key={p.key} title={p.label}>
                  <TextField label="Name" value={bl.parties[p.key]?.name ?? ""} editable={isDraft} onChangeText={(v) => setParty(p.key, { name: v })} />
                  <TextField label="Print Name" value={bl.parties[p.key]?.printName ?? ""} editable={isDraft} onChangeText={(v) => setParty(p.key, { printName: v })} />
                  <TextField label="Address" multiline value={bl.parties[p.key]?.address ?? ""} editable={isDraft} onChangeText={(v) => setParty(p.key, { address: v })} />
                </Section>
              ))}
            </>
          ) : null}

          {tab === "containers" ? (
            <>
              <Section title="Containers">
                <RowsEditor
                  rows={bl.containers || []}
                  onChange={(rows) => patch({ containers: rows })}
                  fields={CONT_FIELDS}
                  readOnly={!isDraft}
                  singular="Container"
                  blank={() => ({ contNo: "", contType: "", linerSealNo: "", customSealNo: "", otSealNo: "", docNoOfPkgs: "", docGrossWt: "", docNetWt: "", docVolume: "" })}
                  title={(c) => `${c.contNo || "Container"} · ${c.contType || ""}`}
                  lines={(c) => [[c.linerSealNo, c.customSealNo, c.otSealNo].filter(Boolean).join(" / ") || null, `Pkgs ${c.docNoOfPkgs || "—"} · Gross ${c.docGrossWt || "—"} · Net ${c.docNetWt || "—"} · CBM ${c.docVolume || "—"}`]}
                />
              </Section>
              <Section title="Other Charges">
                <RowsEditor
                  rows={bl.otherCharges || []}
                  onChange={(rows) => patch({ otherCharges: rows })}
                  fields={CHARGE_FIELDS}
                  readOnly={!isDraft}
                  singular="Charge"
                  blank={() => ({ chargeDesc: "", amount: "" })}
                  title={(c) => c.chargeDesc || "Charge"}
                  lines={(c) => [String(c.amount ?? "")]}
                />
              </Section>
            </>
          ) : null}

          {tab === "description" ? (
            <Section title="Cargo & Description">
              <FieldGrid fields={BL_CARGO} value={bl} onChange={patch} disabled={!isDraft} />
              <Text style={{ color: "#6b7280", fontSize: 12 }}>
                Description {`${bl.description ?? ""}`.length}/{BL_TEXT_LIMIT} · Marks {`${bl.marksAndNos ?? ""}`.length}/{BL_TEXT_LIMIT}
              </Text>
            </Section>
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
        title={confirm === "confirm" ? "Confirm BL" : confirm === "refresh" ? "Refresh from Booking" : "Delete draft"}
        message={
          confirm === "confirm"
            ? "Save and confirm this BL? A confirmed BL is locked."
            : confirm === "refresh"
              ? "Reload parties, cargo and containers from the booking? Unsaved changes here are lost."
              : "Delete this draft BL?"
        }
        confirmLabel={confirm === "confirm" ? "Confirm" : confirm === "refresh" ? "Refresh" : "Delete"}
        busy={busy}
        onCancel={() => setConfirm(null)}
        onConfirm={() => void (confirm === "confirm" ? doConfirm() : confirm === "refresh" ? doRefresh() : doDelete())}
      />
      <FormModal visible={revertOpen} title="Revert to Draft" onClose={() => setRevertOpen(false)} actionLabel="Revert" onAction={() => void doRevert()} busy={busy}>
        <TextField label="Reason" required multiline value={reason} onChangeText={setReason} />
      </FormModal>
    </FormModal>
  );
}

