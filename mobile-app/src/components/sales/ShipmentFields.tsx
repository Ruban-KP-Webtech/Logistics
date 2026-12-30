// The "shipment" block shared by the Enquiry and Quotation forms.

import { CURRENCIES, MASTER_TYPE, SHIPMENT_TYPES, WT_UNITS, opts, type Masters } from "@/api/masters";
import type { ContainerRow } from "@/api/sales";
import { portModeFor } from "@/api/exports";
import { ContainersEditor, containerSummary } from "@/components/shared/editors";
import { MasterField, PortField } from "@/components/shared/lookups";
import { Col, Row, Section } from "@/components/ui/kit";
import { CheckboxField, SelectField, TextField } from "@/components/ui/fields";
import { NumberField, PickerField } from "@/components/ui/pickers";

export const isFcl = (shipmentType?: string) => `${shipmentType ?? ""}`.toUpperCase().includes("FCL");

type Rec = Record<string, any>;

export default function ShipmentFields(props: {
  form: Rec;
  set: (k: string) => (v: any) => void;
  /** Replace several fields at once. */
  patch: (p: Rec) => void;
  containers: ContainerRow[];
  setContainers: (rows: ContainerRow[]) => void;
  masters: Masters;
  reloadMasters: () => void;
}) {
  const { form, set, patch, containers, setContainers, masters, reloadMasters } = props;
  const fcl = isFcl(form.shipmentType);
  const mode = portModeFor(form.shipmentType);

  return (
    <Section title="Shipment">
      <PickerField
        label="Shipment Type"
        value={form.shipmentType}
        options={opts(SHIPMENT_TYPES).map((o) => ({ label: o.label, value: o.value }))}
        onChange={(v) => {
          // onShipmentTypeChange(): non-FCL clears containers + package details.
          if (!isFcl(v)) {
            setContainers([]);
            patch({ shipmentType: v, noOfContainer: "", packageDetails: "" });
          } else set("shipmentType")(v);
        }}
      />
      <TextField label="Place Of Receipt" value={form.placeOfReceipt ?? ""} onChangeText={set("placeOfReceipt")} />
      <PortField label="Origin Port" value={form.originPort} mode={mode} onChange={set("originPort")} />
      <PortField label="Destination Port" value={form.destinationPort} mode={mode} onChange={set("destinationPort")} />
      <TextField label="Place Of Delivery" value={form.placeOfDelivery ?? ""} onChangeText={set("placeOfDelivery")} />

      {fcl ? (
        <>
          <ContainersEditor
            value={containers}
            onChange={(rows) => {
              setContainers(rows);
              patch({ noOfContainer: containerSummary(rows) });
            }}
          />
          <MasterField label="Package Details" value={form.packageDetails} options={masters.packageDetails} masterType={MASTER_TYPE.packageDetails} onChange={set("packageDetails")} onAdded={reloadMasters} />
        </>
      ) : null}

      <MasterField label="Cargo Type" value={form.cargoType} options={masters.cargoTypes} masterType={MASTER_TYPE.cargoType} onChange={set("cargoType")} onAdded={reloadMasters} />
      <CheckboxField label="DG Cargo" value={!!form.dgCargo} onChange={set("dgCargo")} />
      <Row>
        <Col>
          <NumberField label="No Of Packages" value={form.noOfPackages} onChange={set("noOfPackages")} />
        </Col>
        <Col>
          <MasterField label="Package Type" value={form.packageType} options={masters.packageTypes} masterType={MASTER_TYPE.packageType} onChange={set("packageType")} onAdded={reloadMasters} />
        </Col>
      </Row>
      <MasterField label="Shipment Term" value={form.shipmentTerm} options={masters.shipmentTerms} masterType={MASTER_TYPE.shipmentTerm} onChange={set("shipmentTerm")} onAdded={reloadMasters} />
      <SelectField label="WT Unit" value={form.wtUnit ?? "KGS"} options={opts(WT_UNITS)} onChange={set("wtUnit")} />
      <Row>
        <Col>
          <NumberField label="Net Wt" value={form.netWt} onChange={set("netWt")} />
        </Col>
        <Col>
          <NumberField label="Gross Wt" value={form.grossWt} onChange={set("grossWt")} />
        </Col>
        <Col>
          <NumberField label="Charge Wt" value={form.chargeWt} onChange={set("chargeWt")} />
        </Col>
      </Row>
      <Row>
        <Col>
          <NumberField label="Invoice Value" value={form.invoiceValue} onChange={set("invoiceValue")} />
        </Col>
        <Col>
          <SelectField label="Currency" value={form.invoiceCurrency ?? ""} options={opts(CURRENCIES)} onChange={set("invoiceCurrency")} />
        </Col>
      </Row>
      <TextField label="Pickup Location" value={form.pickupLocation ?? ""} onChangeText={set("pickupLocation")} />
      <TextField label="Delivery Location" value={form.deliveryLocation ?? ""} onChangeText={set("deliveryLocation")} />
      <TextField label="Description" multiline value={form.description ?? ""} onChangeText={set("description")} />
      <TextField label="Remarks" multiline value={form.remarks ?? ""} onChangeText={set("remarks")} />
    </Section>
  );
}
