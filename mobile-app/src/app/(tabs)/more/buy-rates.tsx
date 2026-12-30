// pages/sales-module/buy-rate-master
import { errorMessage, toList } from "@/api/client";
import { CONTAINER_TYPES, opts } from "@/api/masters";
import { deleteBuyRates, fetchBuyRates, saveBuyRate, type BuyRate, type BuyRateCharge, type BuyRateFilters } from "@/api/sales";
import { BuyRateChargesEditor } from "@/components/shared/editors";
import Guard from "@/components/shared/Guard";
import { CompanyField, PortField } from "@/components/shared/lookups";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import ListScreen from "@/components/ui/ListScreen";
import { Button, Col, FilterSheet, FormModal, RecordCard, Row, Section, toneFor } from "@/components/ui/kit";
import { SelectField, TextField } from "@/components/ui/fields";
import { PickerField, YmdField } from "@/components/ui/pickers";
import { formatDate, formatMoney } from "@/lib/format";
import { countFilters, usePagedList } from "@/lib/usePagedList";
import { useDebounce } from "@/lib/useDebounce";
import { useMasters } from "@/lib/useMasters";
import { toast } from "@/store/toastStore";
import { useEffect, useState } from "react";

const COMPANY_TYPES = ["CARRIER", "AGENT", "COLOADER", "TRANSPORTER"];
const BR_CONTAINER_TYPES = [...CONTAINER_TYPES, "LCL", "AIR"];
const BR_CURRENCIES = ["USD", "INR", "EUR", "GBP", "AED"];
const STATUSES = [
  { label: "Active", value: 1 },
  { label: "InActive", value: 0 },
];
const STATUS_CHIPS: { label: string; value: number | null }[] = [{ label: "All", value: null }, ...STATUSES];

const BLANK: BuyRate = {
  companyType: "", companyName: "", portOfLoading: "", portOfDestination: "", shipmentType: "", cargoType: "",
  containerType: "", validFrom: "", validTo: "", currency: "USD", totalAmount: "", remarks: "", status: 1,
};

type ExtraFilters = Omit<BuyRateFilters, "companyName" | "status">;

export default function BuyRatesScreen() {
  return (
    <Guard module="buy-rate-master">
      <BuyRates />
    </Guard>
  );
}

function BuyRates() {
  const { masters } = useMasters();
  const [search, setSearch] = useState("");
  const q = useDebounce(search, 400);
  const [status, setStatus] = useState<number | null>(null);
  const [filters, setFilters] = useState<ExtraFilters>({});
  const [draft, setDraft] = useState<ExtraFilters>({});
  const [showFilters, setShowFilters] = useState(false);
  const [edit, setEdit] = useState<BuyRate | null>(null);
  const [charges, setCharges] = useState<BuyRateCharge[]>([]);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const list = usePagedList<BuyRate>((page, limit) => fetchBuyRates(page, limit, { ...filters, companyName: q, status }), [q, status, filters]);

  useEffect(() => {
    if (edit) setCharges(toList<BuyRateCharge>(edit.charges));
    // only when a different record opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edit?.id, edit === null]);

  const set = (k: keyof BuyRate) => (v: any) => setEdit((e) => (e ? { ...e, [k]: v } : e));

  const save = async () => {
    if (!edit) return;
    if (!`${edit.companyName ?? ""}`.trim()) {
      toast.error("Company Name is required");
      return;
    }
    setSaving(true);
    try {
      await saveBuyRate(edit, charges);
      toast.success(edit.id ? "Updated Successfully..!" : "Created Successfully..!");
      setEdit(null);
      void list.refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!edit?.id) return;
    try {
      await deleteBuyRates([edit.id]);
      toast.success("Deleted successfully");
      setConfirmDelete(false);
      setEdit(null);
      void list.refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const d = (k: keyof ExtraFilters) => (v: any) => setDraft((x) => ({ ...x, [k]: v }));

  return (
    <>
      <ListScreen<BuyRate, number | null>
        list={list}
        search={search}
        onSearch={setSearch}
        searchPlaceholder="Search company name"
        chips={{ options: STATUS_CHIPS, value: status, onChange: setStatus }}
        onFilterPress={() => {
          setDraft(filters);
          setShowFilters(true);
        }}
        filterCount={countFilters(filters)}
        onAdd={() => setEdit({ ...BLANK })}
        emptyTitle="No buy rates"
        keyOf={(r, i) => String(r.id ?? i)}
        renderItem={(r) => (
          <RecordCard
            title={r.companyName || "—"}
            subtitle={[r.portOfLoading, r.portOfDestination].filter(Boolean).join(" → ")}
            status={{ label: Number(r.status) === 1 ? "Active" : "InActive", tone: toneFor(r.status) }}
            lines={[
              [r.companyType, r.containerType, r.shipmentType].filter(Boolean).join(" · ") || null,
              `Valid ${formatDate(r.validFrom)} – ${formatDate(r.validTo)} · Total ${r.currency ?? ""} ${formatMoney(r.totalAmount)}`,
            ]}
            onPress={() => setEdit({ ...BLANK, ...r })}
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
        <SelectField label="Company Type" value={draft.companyType ?? ""} options={[{ label: "Any", value: "" }, ...opts(COMPANY_TYPES)]} onChange={d("companyType")} />
        <PortField label="Port Of Loading" value={draft.portOfLoading} onChange={d("portOfLoading")} />
        <PortField label="Port Of Destination" value={draft.portOfDestination} onChange={d("portOfDestination")} />
        <YmdField label="From" value={draft.dateFrom} onChange={d("dateFrom")} />
        <YmdField label="To" value={draft.dateTo} onChange={d("dateTo")} />
      </FilterSheet>

      <FormModal
        visible={!!edit}
        title={edit?.id ? "Edit Buy Rate" : "New Buy Rate"}
        onClose={() => setEdit(null)}
        actionLabel="Save"
        onAction={() => void save()}
        busy={saving}
        footer={edit?.id ? <Button label="Delete" icon="trash-outline" variant="danger" small onPress={() => setConfirmDelete(true)} /> : undefined}
      >
        {edit ? (
          <>
            <Section title="Rate">
              <SelectField label="Company Type" value={edit.companyType ?? ""} options={opts(COMPANY_TYPES)} onChange={set("companyType")} />
              <CompanyField label="Company Name" required value={edit.companyName} onChange={(v) => set("companyName")(v)} />
              <PortField label="Port Of Loading" value={edit.portOfLoading} onChange={set("portOfLoading")} />
              <PortField label="Port Of Destination" value={edit.portOfDestination} onChange={set("portOfDestination")} />
              <PickerField label="Shipment Type" value={edit.shipmentType} options={masters.shipmentTypes} allowFreeText onChange={set("shipmentType")} />
              <PickerField label="Cargo Type" value={edit.cargoType} options={masters.cargoTypes} allowFreeText onChange={set("cargoType")} />
              <PickerField label="Container Type" value={edit.containerType} options={BR_CONTAINER_TYPES} onChange={set("containerType")} />
              <Row>
                <Col>
                  <YmdField label="Valid From" value={edit.validFrom} onChange={set("validFrom")} />
                </Col>
                <Col>
                  <YmdField label="Valid To" value={edit.validTo} onChange={set("validTo")} />
                </Col>
              </Row>
              <SelectField label="Currency" value={edit.currency ?? "USD"} options={opts(BR_CURRENCIES)} onChange={set("currency")} />
              <SelectField label="Status" value={Number(edit.status ?? 1)} options={STATUSES} onChange={(v) => set("status")(Number(v))} />
              <TextField label="Remarks" multiline value={edit.remarks ?? ""} onChangeText={set("remarks")} />
            </Section>
            <BuyRateChargesEditor value={charges} onChange={setCharges} />
          </>
        ) : null}
      </FormModal>

      <ConfirmDialog visible={confirmDelete} title="Delete Buy Rate" message="Move this buy rate to the Recycle Bin?" onCancel={() => setConfirmDelete(false)} onConfirm={() => void remove()} />
    </>
  );
}
