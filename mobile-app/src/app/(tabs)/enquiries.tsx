import { PROSPECTS, SHIPMENT_TYPES, opts, typeLabel } from "@/api/masters";
import { ENQUIRY_STATUSES, fetchEnquiries, type Enquiry, type EnquiryFilters } from "@/api/sales";
import EnquiryFormModal from "@/components/sales/EnquiryFormModal";
import Guard from "@/components/shared/Guard";
import { PortField } from "@/components/shared/lookups";
import ContactActions from "@/components/ui/ContactActions";
import ListScreen from "@/components/ui/ListScreen";
import { FilterSheet, RecordCard, toneFor } from "@/components/ui/kit";
import { SelectField, TextField } from "@/components/ui/fields";
import { PickerField, YmdField } from "@/components/ui/pickers";
import { formatDate } from "@/lib/format";
import { countFilters, usePagedList } from "@/lib/usePagedList";
import { useDebounce } from "@/lib/useDebounce";
import { useState } from "react";

const STATUS_CHIPS: { label: string; value: number | null }[] = [{ label: "All", value: null }, ...ENQUIRY_STATUSES];
const statusLabel = (v: unknown) => ENQUIRY_STATUSES.find((s) => s.value === Number(v))?.label ?? String(v ?? "");

type ExtraFilters = Omit<EnquiryFilters, "company" | "status">;

export default function EnquiriesScreen() {
  return (
    <Guard module="enquiry">
      <Enquiries />
    </Guard>
  );
}

function Enquiries() {
  const [search, setSearch] = useState("");
  const q = useDebounce(search, 400);
  const [status, setStatus] = useState<number | null>(null);
  const [filters, setFilters] = useState<ExtraFilters>({});
  const [draft, setDraft] = useState<ExtraFilters>({});
  const [showFilters, setShowFilters] = useState(false);
  const [editing, setEditing] = useState<Enquiry | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  const list = usePagedList<Enquiry>(
    (page, limit) => fetchEnquiries(page, limit, { ...filters, company: q, status }),
    [q, status, filters],
  );
  const d = (k: keyof ExtraFilters) => (v: any) => setDraft((x) => ({ ...x, [k]: v }));

  return (
    <>
      <ListScreen<Enquiry, number | null>
        list={list}
        search={search}
        onSearch={setSearch}
        searchPlaceholder="Search company"
        chips={{ options: STATUS_CHIPS, value: status, onChange: setStatus }}
        onFilterPress={() => {
          setDraft(filters);
          setShowFilters(true);
        }}
        filterCount={countFilters(filters)}
        onAdd={() => {
          setEditing(null);
          setFormOpen(true);
        }}
        emptyTitle="No enquiries"
        keyOf={(e, i) => String(e.id ?? i)}
        renderItem={(e) => (
          <RecordCard
            title={`${e.enquiryNo || "Enquiry"} · ${e.company || "—"}`}
            subtitle={[e.originPort, e.destinationPort].filter(Boolean).join(" → ")}
            status={{ label: statusLabel(e.status), tone: toneFor(e.status) }}
            lines={[
              [typeLabel(e.shipmentType), e.enquiryProspect, e.quotationSent ? `Quotation sent: ${e.quotationSent}` : null].filter(Boolean).join(" · ") || null,
              `Created ${formatDate(e.createdAt ?? e.enquiryDate)}${e.nextFollowupDate ? ` · Next follow-up ${formatDate(e.nextFollowupDate)}` : ""}`,
              e.contactName ? `${e.contactName}${e.designation ? ` (${e.designation})` : ""}` : null,
            ]}
            footer={e.phone || e.email ? <ContactActions phone={e.phone} email={e.email} clientName={e.contactName} /> : null}
            onPress={() => {
              setEditing(e);
              setFormOpen(true);
            }}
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
        <TextField label="Enquiry No" value={draft.enquiryNo ?? ""} onChangeText={d("enquiryNo")} autoCapitalize="characters" />
        <TextField label="Contact Name" value={draft.contactName ?? ""} onChangeText={d("contactName")} />
        <PortField label="Origin Port" value={draft.originPort} onChange={d("originPort")} />
        <PortField label="Destination Port" value={draft.destinationPort} onChange={d("destinationPort")} />
        <PickerField label="Shipment Type" value={draft.shipmentType} options={opts(SHIPMENT_TYPES)} onChange={d("shipmentType")} />
        <SelectField label="Prospect" value={draft.enquiryProspect ?? ""} options={[{ label: "Any", value: "" }, ...opts(PROSPECTS)]} onChange={d("enquiryProspect")} />
        <SelectField label="Quotation Sent" value={draft.quotationSent ?? ""} options={[{ label: "Any", value: "" }, { label: "Yes", value: "YES" }, { label: "No", value: "NO" }]} onChange={d("quotationSent")} />
        <YmdField label="From" value={draft.dateFrom} onChange={d("dateFrom")} />
        <YmdField label="To" value={draft.dateTo} onChange={d("dateTo")} />
      </FilterSheet>

      <EnquiryFormModal visible={formOpen} enquiry={editing} onClose={() => setFormOpen(false)} onChanged={() => void list.refresh()} />
    </>
  );
}
