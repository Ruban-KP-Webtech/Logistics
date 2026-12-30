// pages/export-module/exp-contract — rates valid from … to …
import { errorMessage } from "@/api/client";
import {
  VALIDITY_FILTERS,
  blankContractLine,
  deleteContract,
  getChargeTypes,
  getContracts,
  portModeFor,
  saveContract,
  validateContract,
  type ChargeType,
  type Contract,
  type ContractLine,
} from "@/api/exports";
import { CATEGORY_TYPES, CONTAINER_TYPES, CURRENCIES, SHIPMENT_TYPES, UNIT_OPTIONS, opts, typeLabel } from "@/api/masters";
import Guard from "@/components/shared/Guard";
import { CompanyField, PortField } from "@/components/shared/lookups";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import ListScreen from "@/components/ui/ListScreen";
import { Button, Col, FilterSheet, FormModal, IconButton, RecordCard, Row, Section, type PillTone } from "@/components/ui/kit";
import { CheckboxField, TextField } from "@/components/ui/fields";
import { NumberField, PickerField, YmdField } from "@/components/ui/pickers";
import { formatDate, formatMoney } from "@/lib/format";
import { useDebounce } from "@/lib/useDebounce";
import { toast } from "@/store/toastStore";
import { useCallback, useEffect, useState } from "react";
import { Text, View } from "react-native";

const ymd = (d: Date) => d.toISOString().slice(0, 10);

function validity(c: Contract, today: string): { label: string; tone: PillTone } {
  if (c.validTo && c.validTo < today) return { label: "Expired", tone: "red" };
  if (c.validFrom && c.validFrom > today) return { label: "Upcoming", tone: "amber" };
  return { label: "Active", tone: "green" };
}

export default function ContractsScreen() {
  return (
    <Guard module="exp-contract">
      <Contracts />
    </Guard>
  );
}

function Contracts() {
  const [search, setSearch] = useState("");
  const q = useDebounce(search, 400);
  const [validityFilter, setValidityFilter] = useState("");
  const [shipmentType, setShipmentType] = useState("");
  const [draftShipment, setDraftShipment] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [rows, setRows] = useState<Contract[]>([]);
  const [today, setToday] = useState(ymd(new Date()));
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chargeTypes, setChargeTypes] = useState<ChargeType[]>([]);
  const [edit, setEdit] = useState<Contract | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const load = useCallback(
    async (mode: "first" | "refresh" = "first") => {
      if (mode === "refresh") setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const r = await getContracts({ search: q, validity: validityFilter, shipmentType });
        setRows(r.rows);
        if (r.today) setToday(r.today);
      } catch (e) {
        setError(errorMessage(e));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [q, validityFilter, shipmentType],
  );

  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    getChargeTypes().then(setChargeTypes).catch(() => setChargeTypes([]));
  }, []);

  const openNew = () => {
    const from = today;
    const to = new Date(from);
    to.setMonth(to.getMonth() + 3);
    to.setDate(to.getDate() - 1);
    setEdit({ contractName: "", company: "", shipmentType: "", originPort: "", destinationPort: "", liner: "", validFrom: from, validTo: ymd(to), remarks: "", lines: [blankContractLine()] });
  };

  /** openEdit(c, copy): renew = same rates, new period starting the day after this one ends. */
  const openEdit = (c: Contract, copy = false) => {
    const e: Contract = JSON.parse(JSON.stringify(c));
    e.lines = (e.lines || []).map((l) => ({ ...blankContractLine(), ...l }));
    if (copy) {
      delete e.id;
      delete e.contractNo;
      const from = new Date(c.validTo as string);
      from.setDate(from.getDate() + 1);
      const to = new Date(from);
      to.setMonth(to.getMonth() + 3);
      to.setDate(to.getDate() - 1);
      e.validFrom = ymd(from);
      e.validTo = ymd(to);
    }
    setEdit(e);
  };

  const setPeriod = (months: number) =>
    setEdit((e) => {
      if (!e?.validFrom) return e;
      const to = new Date(e.validFrom);
      to.setMonth(to.getMonth() + months);
      to.setDate(to.getDate() - 1);
      return { ...e, validTo: ymd(to) };
    });

  const setLine = (i: number, p: Partial<ContractLine>) =>
    setEdit((e) => (e ? { ...e, lines: e.lines.map((l, x) => (x === i ? { ...l, ...p } : l)) } : e));

  /** onChargeType() */
  const pickChargeType = (i: number, id: string) => {
    const ct = chargeTypes.find((t) => String(t.id) === id);
    if (!ct || !edit) return;
    const l = edit.lines[i];
    setLine(i, {
      chargeTypeId: ct.id,
      chargeType: ct.chargeName,
      chargeDescription: l.chargeDescription || ct.chargeDescription || ct.chargeName,
      currency: ct.currency || l.currency,
      sellingRate: ct.defaultRate && !+l.sellingRate ? +ct.defaultRate : l.sellingRate,
      gst: !!ct.gstApplicable,
      gstPer: ct.gstApplicable ? +(ct.gstPercent ?? 18) || 18 : 0,
    });
  };

  const save = async () => {
    if (!edit) return;
    const err = validateContract(edit);
    if (err) {
      toast.error(err);
      return;
    }
    setSaving(true);
    try {
      const res = await saveContract(edit);
      toast.success(res.message || "Saved");
      setEdit(null);
      void load("refresh");
    } catch (e) {
      toast.error(errorMessage(e, "Could not save"));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!edit?.id) return;
    try {
      const res = await deleteContract(edit.id);
      toast.success(res.message || "Deleted");
      setConfirmDelete(false);
      setEdit(null);
      void load("refresh");
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const periodDays =
    edit?.validFrom && edit?.validTo
      ? Math.round((new Date(edit.validTo).getTime() - new Date(edit.validFrom).getTime()) / 86400000) + 1
      : 0;

  const typeOptions = chargeTypes.map((t) => ({ label: t.chargeName, value: String(t.id), sub: t.chargeCode }));

  return (
    <>
      <ListScreen<Contract, string>
        list={{ data: rows, total: rows.length, loading, refreshing, error, reload: () => void load(), refresh: () => void load("refresh") }}
        search={search}
        onSearch={setSearch}
        searchPlaceholder="Search contract / customer / route"
        chips={{ options: VALIDITY_FILTERS, value: validityFilter, onChange: setValidityFilter }}
        onFilterPress={() => {
          setDraftShipment(shipmentType);
          setShowFilters(true);
        }}
        filterCount={shipmentType ? 1 : 0}
        onAdd={openNew}
        emptyTitle="No contracts"
        keyOf={(c, i) => String(c.id ?? i)}
        renderItem={(c) => {
          const v = validity(c, today);
          return (
            <RecordCard
              title={`${c.contractNo ?? ""} ${c.company ?? ""}`.trim() || "Contract"}
              subtitle={[typeLabel(c.shipmentType), [c.originPort, c.destinationPort].filter(Boolean).join(" → ")].filter(Boolean).join(" · ")}
              status={v}
              lines={[`Valid ${formatDate(c.validFrom)} – ${formatDate(c.validTo)}`, `${c.lines.length} rate line(s)${c.createdBy ? ` · by ${c.createdBy}` : ""}`]}
              onPress={() => openEdit(c)}
            />
          );
        }}
      />

      <FilterSheet
        visible={showFilters}
        onClose={() => setShowFilters(false)}
        onApply={() => {
          setShipmentType(draftShipment);
          setShowFilters(false);
        }}
        onClear={() => {
          setShipmentType("");
          setShowFilters(false);
        }}
      >
        <PickerField label="Shipment Type" value={draftShipment} options={opts(SHIPMENT_TYPES)} onChange={setDraftShipment} />
      </FilterSheet>

      <FormModal
        visible={!!edit}
        title={edit?.id ? edit.contractNo || "Contract" : "New Contract"}
        onClose={() => setEdit(null)}
        actionLabel="Save"
        onAction={() => void save()}
        busy={saving}
        footer={
          edit?.id ? (
            <>
              <Button label="Renew" icon="refresh" small variant="outline" onPress={() => openEdit(edit, true)} />
              <Button label="Delete" icon="trash-outline" small variant="danger" onPress={() => setConfirmDelete(true)} />
            </>
          ) : undefined
        }
      >
        {edit ? (
          <>
            <Section title="Contract">
              <TextField label="Contract Name" value={edit.contractName ?? ""} onChangeText={(v) => setEdit({ ...edit, contractName: v })} />
              <CompanyField label="Customer" value={edit.company} onChange={(v) => setEdit({ ...edit, company: v })} />
              <PickerField label="Shipment Type" value={edit.shipmentType} options={opts(SHIPMENT_TYPES)} onChange={(v) => setEdit({ ...edit, shipmentType: v })} />
              <PortField label="Origin Port" value={edit.originPort} mode={portModeFor(edit.shipmentType)} onChange={(v) => setEdit({ ...edit, originPort: v })} />
              <PortField label="Destination Port" value={edit.destinationPort} mode={portModeFor(edit.shipmentType)} onChange={(v) => setEdit({ ...edit, destinationPort: v })} />
              <CompanyField label="Liner" type="LINER" value={edit.liner} onChange={(v) => setEdit({ ...edit, liner: v })} />
              <Row>
                <Col>
                  <YmdField label="Valid From" required value={edit.validFrom} onChange={(v) => setEdit({ ...edit, validFrom: v })} />
                </Col>
                <Col>
                  <YmdField label="Valid To" required value={edit.validTo} onChange={(v) => setEdit({ ...edit, validTo: v })} />
                </Col>
              </Row>
              <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
                {[["1 month", 1], ["3 months", 3], ["6 months", 6], ["1 year", 12]].map(([l, m]) => (
                  <Button key={l as string} label={l as string} small variant="outline" onPress={() => setPeriod(m as number)} />
                ))}
              </View>
              {periodDays ? <Text style={{ color: "#6b7280", marginBottom: 8 }}>{periodDays} days</Text> : null}
              <TextField label="Remarks" multiline value={edit.remarks ?? ""} onChangeText={(v) => setEdit({ ...edit, remarks: v })} />
            </Section>

            <Section
              title={`Rate lines (${edit.lines.length})`}
              right={<Button label="Add Line" icon="add" small variant="outline" onPress={() => setEdit({ ...edit, lines: [...edit.lines, blankContractLine()] })} />}
            >
              {edit.lines.map((l, i) => (
                <View key={i} style={{ borderTopWidth: i ? 1 : 0, borderTopColor: "#eef0f3", paddingTop: i ? 10 : 0, marginBottom: 6 }}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                    <Text style={{ fontWeight: "600" }}>
                      #{i + 1} · Margin {formatMoney((+l.sellingRate || 0) - (+l.buyingRate || 0))}
                    </Text>
                    <View style={{ flexDirection: "row" }}>
                      <IconButton icon="copy-outline" label="Copy line" onPress={() => setEdit({ ...edit, lines: [...edit.lines.slice(0, i + 1), { ...l }, ...edit.lines.slice(i + 1)] })} />
                      <IconButton icon="trash-outline" color="#dc3545" label="Remove line" onPress={() => setEdit({ ...edit, lines: edit.lines.filter((_, x) => x !== i) })} />
                    </View>
                  </View>
                  <PickerField label="Category" value={l.categoryType} options={CATEGORY_TYPES} onChange={(v) => setLine(i, { categoryType: v })} />
                  <PickerField label="Charge Type" required value={l.chargeTypeId ? String(l.chargeTypeId) : ""} options={typeOptions} onChange={(v) => pickChargeType(i, v)} />
                  <TextField label="Description" value={l.chargeDescription} onChangeText={(v) => setLine(i, { chargeDescription: v })} />
                  <Row>
                    <Col>
                      <PickerField label="Unit" value={l.unit} options={UNIT_OPTIONS} allowFreeText onChange={(v) => setLine(i, { unit: v })} />
                    </Col>
                    <Col>
                      <PickerField label="Container" value={l.containerType} options={CONTAINER_TYPES} onChange={(v) => setLine(i, { containerType: v })} />
                    </Col>
                  </Row>
                  <Row>
                    <Col>
                      <PickerField label="Currency" value={l.currency} options={CURRENCIES} onChange={(v) => setLine(i, { currency: v })} />
                    </Col>
                    <Col>
                      <NumberField label="Buying" value={l.buyingRate} onChange={(v) => setLine(i, { buyingRate: v as any })} />
                    </Col>
                    <Col>
                      <NumberField label="Selling" value={l.sellingRate} onChange={(v) => setLine(i, { sellingRate: v as any })} />
                    </Col>
                  </Row>
                  <Row>
                    <Col>
                      <CheckboxField label="GST" value={!!l.gst} onChange={(v) => setLine(i, { gst: v })} />
                    </Col>
                    <Col>{l.gst ? <NumberField label="GST %" value={l.gstPer} onChange={(v) => setLine(i, { gstPer: v as any })} /> : null}</Col>
                  </Row>
                </View>
              ))}
            </Section>
          </>
        ) : null}
      </FormModal>

      <ConfirmDialog visible={confirmDelete} title="Delete Contract" message="Delete this contract?" onCancel={() => setConfirmDelete(false)} onConfirm={() => void remove()} />
    </>
  );
}
