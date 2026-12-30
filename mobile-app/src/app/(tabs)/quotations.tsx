import { CUSTOMER_TYPES, SHIPMENT_TYPES, opts, typeLabel } from "@/api/masters";
import { QUOTATION_STATUSES, deleteQuotation, fetchQuotations, type Quotation, type QuotationFilters } from "@/api/sales";
import QuotationFormModal from "@/components/sales/QuotationFormModal";
import Guard from "@/components/shared/Guard";
import ContactActions from "@/components/ui/ContactActions";
import ListScreen from "@/components/ui/ListScreen";
import { FilterSheet, IconButton, RecordCard, toneFor } from "@/components/ui/kit";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { errorMessage } from "@/api/client";
import { toast } from "@/store/toastStore";
import { View } from "react-native";
import { SelectField, TextField } from "@/components/ui/fields";
import { PickerField, YmdField } from "@/components/ui/pickers";
import { formatDate } from "@/lib/format";
import { countFilters, usePagedList } from "@/lib/usePagedList";
import { useDebounce } from "@/lib/useDebounce";
import { useMasters } from "@/lib/useMasters";
import { useState } from "react";

const STATUS_CHIPS: { label: string; value: number | null }[] = [{ label: "All", value: null }, ...QUOTATION_STATUSES];
const statusLabel = (v: unknown) => QUOTATION_STATUSES.find((s) => s.value === Number(v))?.label ?? String(v ?? "");

type ExtraFilters = Omit<QuotationFilters, "company" | "status">;

export default function QuotationsScreen() {
  return (
    <Guard module="quotation">
      <Quotations />
    </Guard>
  );
}

function Quotations() {
  const { masters } = useMasters();
  const [search, setSearch] = useState("");
  const q = useDebounce(search, 400);
  const [status, setStatus] = useState<number | null>(null);
  const [filters, setFilters] = useState<ExtraFilters>({});
  const [draft, setDraft] = useState<ExtraFilters>({});
  const [showFilters, setShowFilters] = useState(false);
  const [editing, setEditing] = useState<Quotation | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<number | null>(null);

  const list = usePagedList<Quotation>(
    (page, limit) => fetchQuotations(page, limit, { ...filters, company: q, status }),
    [q, status, filters],
  );
  const d = (k: keyof ExtraFilters) => (v: any) => setDraft((x) => ({ ...x, [k]: v }));

  return (
    <>
      <ListScreen<Quotation, number | null>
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
        emptyTitle="No quotations"
        keyOf={(x, i) => String(x.id ?? i)}
        renderItem={(x) => (
          <RecordCard
            title={`${x.quotationNo || "Quotation"} · ${x.company || "—"}`}
            subtitle={[x.originPort, x.destinationPort].filter(Boolean).join(" → ")}
            status={{ label: statusLabel(x.status), tone: toneFor(x.status) }}
            lines={[
              [formatDate(x.quotationDate), x.quotationType, typeLabel(x.shipmentType), x.shipmentTerm].filter(Boolean).join(" · "),
              [x.salesContact ? `Sales: ${x.salesContact}` : null, x.contactName].filter(Boolean).join(" · ") || null,
            ]}
            footer={
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 6 }}>
                {x.mobile || x.email ? <ContactActions phone={x.mobile} email={x.email} clientName={x.contactName} /> : <View />}
                <View style={{ flexDirection: "row", gap: 14 }}>
                  <IconButton icon="create-outline" color="#198754" label="Edit" onPress={() => { setEditing(x); setFormOpen(true); }} />
                  <IconButton icon="trash-outline" color="#dc3545" label="Delete" onPress={() => x.id && setDeleteId(x.id)} />
                </View>
              </View>
            }
            onPress={() => {
              setEditing(x);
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
        <TextField label="Quotation No" value={draft.quotationNo ?? ""} onChangeText={d("quotationNo")} autoCapitalize="characters" />
        <TextField label="Quotation Ref" value={draft.quotationRef ?? ""} onChangeText={d("quotationRef")} />
        <TextField label="Contact Name" value={draft.contactName ?? ""} onChangeText={d("contactName")} />
        <SelectField label="Quotation Type" value={draft.quotationType ?? ""} options={[{ label: "Any", value: "" }, { label: "Normal", value: "NORMAL" }, { label: "Detailed", value: "DETAILED" }]} onChange={d("quotationType")} />
        <SelectField label="Customer Type" value={draft.customerType ?? ""} options={[{ label: "Any", value: "" }, ...CUSTOMER_TYPES]} onChange={d("customerType")} />
        <PickerField label="Shipment Type" value={draft.shipmentType} options={opts(SHIPMENT_TYPES)} onChange={d("shipmentType")} />
        <PickerField label="Shipment Term" value={draft.shipmentTerm} options={masters.shipmentTerms} onChange={d("shipmentTerm")} />
        <YmdField label="From" value={draft.dateFrom} onChange={d("dateFrom")} />
        <YmdField label="To" value={draft.dateTo} onChange={d("dateTo")} />
      </FilterSheet>

      <ConfirmDialog
        visible={deleteId !== null}
        title="Confirm Deletion"
        message="Are you sure you want to delete this item? This action cannot be undone."
        confirmLabel="Delete"
        onCancel={() => setDeleteId(null)}
        onConfirm={() => {
          const id = deleteId!;
          setDeleteId(null);
          deleteQuotation(id)
            .then(() => {
              toast.success("Moved to Recycle Bin!");
              void list.refresh();
            })
            .catch((e) => toast.error(errorMessage(e)));
        }}
      />

      <QuotationFormModal visible={formOpen} quotation={editing} onClose={() => setFormOpen(false)} onChanged={() => void list.refresh()} />
    </>
  );
}
