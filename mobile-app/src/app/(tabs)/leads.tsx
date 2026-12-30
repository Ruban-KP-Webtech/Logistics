// pages/sales-module/leads — "Lead Company Listing".
import { errorMessage } from "@/api/client";
import { PROSPECTS, opts } from "@/api/masters";
import { LEAD_STATUSES, convertLeadToEnquiry, deleteLead, deleteLeads, fetchLeads, type Lead, type LeadFilters } from "@/api/sales";
import LeadFormModal from "@/components/sales/LeadFormModal";
import Guard from "@/components/shared/Guard";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import ListScreen from "@/components/ui/ListScreen";
import { Button, FilterSheet, IconButton, RecordCard, type PillTone } from "@/components/ui/kit";
import { SelectField, TextField } from "@/components/ui/fields";
import { PickerField, YmdField } from "@/components/ui/pickers";
import { COUNTRIES } from "@/lib/countries";
import { formatDate } from "@/lib/format";
import { countFilters, usePagedList } from "@/lib/usePagedList";
import { useDebounce } from "@/lib/useDebounce";
import { useMasters } from "@/lib/useMasters";
import { toast } from "@/store/toastStore";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";

const STATUS_CHIPS: { label: string; value: number | null }[] = [{ label: "All", value: null }, ...LEAD_STATUSES];
const BADGE: Record<number, { label: string; tone: PillTone }> = {
  1: { label: "Open", tone: "green" },
  0: { label: "Closed", tone: "red" },
  3: { label: "Enq_Converted", tone: "blue" },
};

type ExtraFilters = Omit<LeadFilters, "companyName" | "status">;

export default function LeadsScreen() {
  return (
    <Guard module="leads">
      <Leads />
    </Guard>
  );
}

function Leads() {
  const router = useRouter();
  const { masters } = useMasters();
  const [search, setSearch] = useState("");
  const q = useDebounce(search, 400);
  const [status, setStatus] = useState<number | null>(null);
  const [filters, setFilters] = useState<ExtraFilters>({});
  const [draft, setDraft] = useState<ExtraFilters>({});
  const [showFilters, setShowFilters] = useState(false);
  const [editing, setEditing] = useState<Lead | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [confirm, setConfirm] = useState<{ kind: "delete" | "bulk" | "convert"; lead?: Lead } | null>(null);
  const [busy, setBusy] = useState(false);

  const list = usePagedList<Lead>((page, limit) => fetchLeads(page, limit, { ...filters, companyName: q, status }), [q, status, filters]);
  const d = (k: keyof ExtraFilters) => (v: any) => setDraft((x) => ({ ...x, [k]: v }));

  const toggle = (id?: number) =>
    id &&
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const runConfirm = async () => {
    if (!confirm) return;
    setBusy(true);
    try {
      if (confirm.kind === "delete" && confirm.lead?.id) {
        await deleteLead(confirm.lead.id);
        toast.success("Moved to Recycle Bin!");
      } else if (confirm.kind === "bulk") {
        await deleteLeads(Array.from(selected));
        toast.success("Moved to Recycle Bin!");
        setSelected(new Set());
      } else if (confirm.kind === "convert" && confirm.lead?.id) {
        await convertLeadToEnquiry(confirm.lead.id);
        toast.success("Converted to enquiry!");
        router.push("/enquiries");
      }
      setConfirm(null);
      void list.refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const open = (l: Lead | null) => {
    setEditing(l);
    setFormOpen(true);
  };

  return (
    <>
      <ListScreen<Lead, number | null>
        list={list}
        search={search}
        onSearch={setSearch}
        searchPlaceholder="Company Name"
        chips={{ options: STATUS_CHIPS, value: status, onChange: setStatus }}
        onFilterPress={() => {
          setDraft(filters);
          setShowFilters(true);
        }}
        filterCount={countFilters(filters)}
        onAdd={() => open(null)}
        emptyTitle="No records found"
        header={
          selected.size ? (
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 12, paddingBottom: 4 }}>
              <Button label="Clear" small variant="ghost" onPress={() => setSelected(new Set())} />
              <Button label={`Delete Selected (${selected.size})`} icon="trash-outline" small variant="danger" onPress={() => setConfirm({ kind: "bulk" })} />
            </View>
          ) : null
        }
        keyOf={(l, i) => String(l.id ?? i)}
        renderItem={(l, i) => {
          const badge = BADGE[Number(l.status)];
          return (
            <RecordCard
              title={`${i + 1}. ${l.companyName || "—"}`}
              subtitle={[l.prospect, l.salesContact].filter(Boolean).join(" · ")}
              status={badge ?? null}
              selected={!!l.id && selected.has(l.id)}
              lines={[
                `Created Date ${formatDate(l.createdAt)} · Next Followup ${formatDate(l.nextFollowupDate)}`,
                l.leadSource ? `Lead Source: ${l.leadSource}` : null,
              ]}
              onPress={() => (selected.size ? toggle(l.id) : open(l))}
              onLongPress={() => toggle(l.id)}
              footer={
                <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 14, marginTop: 6 }}>
                  <IconButton icon="swap-horizontal" color="#0dcaf0" label="Convert to Enquiry" onPress={() => setConfirm({ kind: "convert", lead: l })} />
                  <IconButton icon="create-outline" color="#198754" label="Edit" onPress={() => open(l)} />
                  <IconButton icon="trash-outline" color="#dc3545" label="Delete" onPress={() => setConfirm({ kind: "delete", lead: l })} />
                </View>
              }
            />
          );
        }}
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
        <TextField label="Sales Contact" value={draft.salesContact ?? ""} onChangeText={d("salesContact")} />
        <SelectField label="Domestic/Overseas" value={draft.domesticOverseas ?? ""} options={[{ label: "---SELECT---", value: "" }, { label: "Domestic", value: "DOMESTIC" }, { label: "Overseas", value: "OVERSEAS" }]} onChange={d("domesticOverseas")} />
        <PickerField label="Country" placeholder="---SELECT---" value={draft.country} options={COUNTRIES} onChange={d("country")} />
        <SelectField label="Prospect" value={draft.prospect ?? ""} options={[{ label: "---SELECT---", value: "" }, ...opts(PROSPECTS)]} onChange={d("prospect")} />
        <YmdField label="Created Date From" value={draft.dateFrom} onChange={d("dateFrom")} />
        <YmdField label="Created Date To" value={draft.dateTo} onChange={d("dateTo")} />
        <PickerField label="Lead Source" placeholder="---SELECT---" value={draft.leadSource} options={masters.leadSources} onChange={d("leadSource")} />
        <PickerField label="Cargo Type" placeholder="Select" value={draft.cargoType} options={masters.cargoTypes} onChange={d("cargoType")} />
        <PickerField label="Service Type" placeholder="Select" value={draft.serviceType} options={masters.serviceTypes} onChange={d("serviceType")} />
        <PickerField label="Template" placeholder="---SELECT---" value={draft.template} options={masters.templates} onChange={d("template")} />
        <Text style={{ color: "#6b7280", fontSize: 12 }}>Status is the chip row above the list.</Text>
      </FilterSheet>

      <LeadFormModal visible={formOpen} lead={editing} onClose={() => setFormOpen(false)} onChanged={() => void list.refresh()} />

      <ConfirmDialog
        visible={confirm !== null}
        title={confirm?.kind === "convert" ? "Convert to Enquiry" : "Confirm Deletion"}
        message={
          confirm?.kind === "convert"
            ? `Convert ${confirm.lead?.companyName ?? ""} into an enquiry? The company, contact and prospect details will be carried over.`
            : confirm?.kind === "bulk"
              ? `Are you sure you want to delete ${selected.size} selected item(s)? This action cannot be undone.`
              : "Are you sure you want to delete this item? This action cannot be undone."
        }
        confirmLabel={confirm?.kind === "convert" ? "Convert" : "Delete"}
        busy={busy}
        onCancel={() => setConfirm(null)}
        onConfirm={() => void runConfirm()}
      />
    </>
  );
}
