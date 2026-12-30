// quotation.component.html "Shipment Details" — the fields depend on the
// shipment type, exactly like the web:
//   isFcl() (type contains FCL)              → No Of Container, Package Details (+), Stuffing Type
//   isAir() (type contains AIR)              → Volumetric Weight, Stackable, Air Liner, Flight
//   isSea() (SEA, or any FCL / LCL type)     → Volume (CBM), Liner, Vessel, Voyage No
// Everything else is shown for every type. Changing the type clears the
// fields the new type does not use (onShipmentTypeChange).

import { getVessels, type Vessel } from "@/api/exports";
import { CURRENCIES, MASTER_TYPE, SHIPMENT_TYPES, STACKABLE_OPTIONS, STUFFING_TYPES, WT_UNITS, type Masters } from "@/api/masters";
import type { ContainerRow } from "@/api/sales";
import { ContainersEditor, containerSummary } from "@/components/shared/editors";
import { CompanyField, MasterField, PortField } from "@/components/shared/lookups";
import { Col, FormModal, Row, Section } from "@/components/ui/kit";
import { CheckboxField, SelectField, TextField } from "@/components/ui/fields";
import { PickerField, TimeField, YmdField } from "@/components/ui/pickers";
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";

type Rec = Record<string, any>;

const st = (f: Rec) => `${f.shipmentType ?? ""}`.toUpperCase();
export const isAir = (f: Rec) => st(f).includes("AIR");
export const isFcl = (f: Rec) => st(f).includes("FCL");
export const isLcl = (f: Rec) => st(f).includes("LCL");
export const isSea = (f: Rec) => st(f).includes("SEA") || isFcl(f) || isLcl(f);

/** onShipmentTypeChange(): the fields the new type does not use are cleared. */
export function shipmentTypePatch(next: string): Rec {
  const f = { shipmentType: next };
  const p: Rec = { shipmentType: next };
  if (!isFcl(f)) Object.assign(p, { noOfContainer: "", stuffingType: "" });
  if (!isAir(f)) Object.assign(p, { volumetricWeight: "", stackable: "", airLiner: "", flight: "" });
  if (!isSea(f)) Object.assign(p, { volumeCbm: "", liner: "", vessel: "", voyageNo: "" });
  return p;
}

const select = (list: readonly string[], empty = "---SELECT---") => [{ label: empty, value: "" }, ...list.map((v) => ({ label: v, value: v }))];

/** transitTime is a datetime-local value: "YYYY-MM-DDTHH:mm". */
function splitDateTime(v?: string): { date: string; time: string; legacy: string } {
  const s = `${v ?? ""}`.trim();
  const m = s.match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}))?/);
  if (m) return { date: m[1], time: m[2] ?? "", legacy: "" };
  return { date: "", time: "", legacy: s }; // transitTimeLegacy: free text saved before
}

export default function QuotationShipment(props: {
  form: Rec;
  patch: (p: Rec) => void;
  containers: ContainerRow[];
  setContainers: (rows: ContainerRow[]) => void;
  masters: Masters;
  reloadMasters: () => void;
}) {
  const { form, patch, containers, setContainers, masters, reloadMasters } = props;
  const set = (k: string) => (v: any) => patch({ [k]: v });
  const [vessels, setVessels] = useState<Vessel[]>([]);
  const [containerOpen, setContainerOpen] = useState(false);

  useEffect(() => {
    getVessels().then(setVessels).catch(() => setVessels([]));
  }, []);

  const fcl = isFcl(form);
  const air = isAir(form);
  const sea = isSea(form);
  const portMode = st(form).includes("AIR") ? "air" : "sea";

  // linerVessels: the picked liner's vessels, or every vessel when it has none.
  const liner = `${form.liner ?? ""}`.trim().toUpperCase();
  const own = liner ? vessels.filter((v) => `${v.liner ?? ""}`.toUpperCase() === liner) : [];
  const vesselOptions = (own.length ? own : vessels).map((v) => ({
    label: `${v.vesselName}${v.vesselImo ? ` (IMO ${v.vesselImo})` : ""}`,
    value: v.vesselName,
  }));
  if (form.vessel && !vesselOptions.some((o) => o.value === form.vessel)) vesselOptions.unshift({ label: form.vessel, value: form.vessel });

  const tt = splitDateTime(form.transitTime);
  const setTransit = (date: string, time: string) => patch({ transitTime: date ? (time ? `${date}T${time}` : `${date}T00:00`) : "" });

  return (
    <Section title="Shipment Details">
      <SelectField
        label="Shipment Type"
        required
        value={form.shipmentType ?? ""}
        options={select(SHIPMENT_TYPES)}
        onChange={(v) => {
          patch(shipmentTypePatch(v));
          if (!isFcl({ shipmentType: v })) setContainers([]);
        }}
      />
      <PortField label="Place Of Receipt" value={form.placeOfReceipt} onChange={set("placeOfReceipt")} />
      <PortField label="Origin Port" required mode={portMode} value={form.originPort} onChange={set("originPort")} />
      <PortField label="Destination Port" required mode={portMode} value={form.destinationPort} onChange={set("destinationPort")} />
      <PortField label="Place Of Delivery" value={form.placeOfDelivery} onChange={set("placeOfDelivery")} />

      {fcl ? (
        <>
          <Text style={{ fontSize: 13, color: "#6b7280", marginBottom: 6 }}>No Of Container</Text>
          <Pressable
            onPress={() => {
              if (!containers.length) setContainers([{ noOfContainer: 1, containerType: "" }]);
              setContainerOpen(true);
            }}
            style={{ flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: "#e5e7eb", borderRadius: 8, padding: 12, marginBottom: 14, gap: 8 }}
          >
            <Text style={{ flex: 1, color: form.noOfContainer ? "#111827" : "#9ca3af" }}>{form.noOfContainer || "Add containers"}</Text>
            <Ionicons name="add-circle-outline" size={20} color="#0168dd" />
          </Pressable>
          <MasterField
            label="Package Details"
            value={form.packageDetails}
            options={masters.packageDetails}
            masterType={MASTER_TYPE.packageDetails}
            onChange={set("packageDetails")}
            onAdded={reloadMasters}
          />
        </>
      ) : null}

      <TextField label="No Of Packages" placeholder="No Of Packages" value={`${form.noOfPackages ?? ""}`} onChangeText={set("noOfPackages")} />
      <PickerField label="Package Type" placeholder="---SELECT---" value={form.packageType} options={masters.packageTypes} onChange={set("packageType")} />
      <PickerField label="Shipment Term" placeholder="---SELECT---" value={form.shipmentTerm} options={masters.shipmentTerms} onChange={set("shipmentTerm")} />
      <MasterField label="Cargo Type" value={form.cargoType} options={masters.cargoTypes} masterType={MASTER_TYPE.cargoType} onChange={set("cargoType")} onAdded={reloadMasters} />
      <CheckboxField label="DG Cargo" value={!!form.dgCargo && form.dgCargo !== "0"} onChange={set("dgCargo")} />

      {fcl ? <SelectField label="Stuffing Type" value={form.stuffingType ?? ""} options={select(STUFFING_TYPES)} onChange={set("stuffingType")} /> : null}

      <SelectField label="WT Unit" value={form.wtUnit || "KGS"} options={WT_UNITS.map((w) => ({ label: w, value: w }))} onChange={set("wtUnit")} />
      <Row>
        <Col>
          <TextField label="Net Weight" placeholder="Net Weight" value={`${form.netWt ?? ""}`} onChangeText={set("netWt")} keyboardType="decimal-pad" />
        </Col>
        <Col>
          <TextField label="Gross WT" placeholder="Gross WT" value={`${form.grossWt ?? ""}`} onChangeText={set("grossWt")} keyboardType="decimal-pad" />
        </Col>
      </Row>
      {air ? <TextField label="Volumetric Weight" placeholder="Volumetric Weight" value={`${form.volumetricWeight ?? ""}`} onChangeText={set("volumetricWeight")} /> : null}
      {sea ? <TextField label="Volume (CBM)" placeholder="Volume (in Cbm)" value={`${form.volumeCbm ?? ""}`} onChangeText={set("volumeCbm")} /> : null}
      <TextField label="Charge WT" placeholder="Charge WT" value={`${form.chargeWt ?? ""}`} onChangeText={set("chargeWt")} keyboardType="decimal-pad" />

      {air ? (
        <>
          <SelectField label="Stackable" value={form.stackable ?? ""} options={select(STACKABLE_OPTIONS)} onChange={set("stackable")} />
          <TextField label="Air Liner" placeholder="Air Liner" value={form.airLiner ?? ""} onChangeText={set("airLiner")} />
          <TextField label="Flight" placeholder="Flight" value={form.flight ?? ""} onChangeText={set("flight")} />
        </>
      ) : null}

      {sea ? (
        <>
          <CompanyField label="Liner" type="LINER" allowFreeText={false} value={form.liner} onChange={(v) => set("liner")(v)} />
          <PickerField label="Vessel" placeholder="---SELECT---" value={form.vessel} options={vesselOptions} onChange={set("vessel")} />
          <TextField label="Voyage No" placeholder="Voyage No" value={form.voyageNo ?? ""} onChangeText={set("voyageNo")} />
        </>
      ) : null}

      <CompanyField label="Overseas Agent" type="OVERSEAS_AGENT" allowFreeText={false} value={form.overseasAgent} onChange={(v) => set("overseasAgent")(v)} />
      <CompanyField label="Party Ref" allowFreeText={false} value={form.partyRef} onChange={(v) => set("partyRef")(v)} />

      <YmdField label="Cut Off Date" value={form.cutOffDate} onChange={set("cutOffDate")} />
      <Row>
        <Col>
          <YmdField label="ETD" value={form.etd} onChange={set("etd")} />
        </Col>
        <Col>
          <YmdField label="ETA" value={form.eta} onChange={set("eta")} />
        </Col>
      </Row>
      <Row>
        <Col>
          <YmdField label="Transit Time (date)" value={tt.date} onChange={(d) => setTransit(d, tt.time)} />
        </Col>
        <Col>
          <TimeField label="Time" value={tt.time} onChange={(t) => setTransit(tt.date || new Date().toISOString().slice(0, 10), t)} />
        </Col>
      </Row>
      {tt.legacy ? <Text style={{ color: "#6b7280", fontSize: 12, marginTop: -8, marginBottom: 10 }}>Saved earlier as: {tt.legacy}</Text> : null}
      <TextField label="Pickup/Delivery Term" placeholder="Pickup/Delivery Term" value={form.pickupDeliveryTerm ?? ""} onChangeText={set("pickupDeliveryTerm")} />

      <TextField label="Additional Info 1" placeholder="Additional Info 1" value={form.additionalInfo1 ?? ""} onChangeText={set("additionalInfo1")} />
      <TextField label="Additional Info 2" placeholder="Additional Info 2" value={form.additionalInfo2 ?? ""} onChangeText={set("additionalInfo2")} />
      <Row>
        <View style={{ flex: 2 }}>
          <TextField label="Invoice Value" placeholder="Invoice Value" value={`${form.invoiceValue ?? ""}`} onChangeText={set("invoiceValue")} keyboardType="decimal-pad" />
        </View>
        <Col>
          <SelectField label="Currency" value={form.invoiceCurrency ?? ""} options={select(CURRENCIES, "---")} onChange={set("invoiceCurrency")} />
        </Col>
      </Row>

      <TextField label="Pickup Location" multiline value={form.pickupLocation ?? ""} onChangeText={set("pickupLocation")} />
      <TextField label="Delivery Location" multiline value={form.deliveryLocation ?? ""} onChangeText={set("deliveryLocation")} />
      <TextField label="Description" multiline value={form.description ?? ""} onChangeText={set("description")} />
      <TextField label="Notes / Remarks" multiline value={form.remarks ?? ""} onChangeText={set("remarks")} />
      <TextField label="Terms & Conditions" multiline value={form.termsConditions ?? ""} onChangeText={set("termsConditions")} />

      {/* #containerModal */}
      <FormModal
        visible={containerOpen}
        title="Container Details"
        onClose={() => setContainerOpen(false)}
        actionLabel="Save"
        onAction={() => {
          patch({ noOfContainer: containerSummary(containers) });
          setContainerOpen(false);
        }}
      >
        <ContainersEditor
          value={containers}
          onChange={(rows) => {
            setContainers(rows);
            patch({ noOfContainer: containerSummary(rows) });
          }}
        />
      </FormModal>
    </Section>
  );
}
