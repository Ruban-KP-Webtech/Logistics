// Small row editors used inside forms: contact persons (Leads),
// container counts (Enquiry / Quotation), buy-rate charges.

import type { BuyRateCharge, ContainerRow, LeadContact } from "@/api/sales";
import { blankContact } from "@/api/sales";
import { CONTAINER_TYPES } from "@/api/masters";
import { Button, IconButton, Section } from "@/components/ui/kit";
import { CheckboxField, TextField } from "@/components/ui/fields";
import { NumberField, PickerField } from "@/components/ui/pickers";
import ContactActions from "@/components/ui/ContactActions";
import { DIAL_CODES } from "@/lib/countries";
import { Text, View } from "react-native";

/** leads.component.html "Contact" table: Name, Designation, Phone (+ dial code), Email, Key Person, Delete. */
export function ContactsEditor({ value, onChange }: { value: LeadContact[]; onChange: (v: LeadContact[]) => void }) {
  const update = (i: number, patch: Partial<LeadContact>) => onChange(value.map((c, x) => (x === i ? { ...c, ...patch } : c)));
  const dialOptions = DIAL_CODES.map((d) => ({ label: `${d.flag} ${d.code}`, value: d.code, sub: d.name }));
  return (
    <View>
      <Button label="ADD" icon="add-circle-outline" small variant="success" onPress={() => onChange([...value, blankContact(false)])} style={{ alignSelf: "flex-start", marginBottom: 8 }} />
      {value.length === 0 ? <Text style={{ color: "#9ca3af", marginBottom: 8 }}>No contacts added</Text> : null}
      {value.map((c, i) => (
        <View key={i} style={{ borderWidth: 1, borderColor: "#e5e7eb", borderRadius: 8, padding: 10, marginBottom: 10 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
            <Text style={{ fontWeight: "600" }}>Contact {i + 1}</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <ContactActions phone={c.phone ? `${c.countryCode || ""}${c.phone}` : ""} email={c.email} clientName={c.name} />
              <IconButton icon="trash-outline" color="#dc3545" label="Delete contact" onPress={() => onChange(value.filter((_, x) => x !== i))} />
            </View>
          </View>
          <TextField label="Name" placeholder="Name" value={c.name} onChangeText={(v) => update(i, { name: v })} />
          <TextField label="Designation" placeholder="Designation" value={c.designation} onChangeText={(v) => update(i, { designation: v })} />
          <View style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ width: 120 }}>
              <PickerField label="Code" value={c.countryCode || "+91"} options={dialOptions} allowFreeText clearable={false} onChange={(v) => update(i, { countryCode: v })} />
            </View>
            <View style={{ flex: 1 }}>
              <TextField label="Phone" placeholder="81234 56789" value={c.phone} onChangeText={(v) => update(i, { phone: v })} keyboardType="phone-pad" />
            </View>
          </View>
          <TextField label="Email" placeholder="Email" value={c.email} onChangeText={(v) => update(i, { email: v })} keyboardType="email-address" autoCapitalize="none" />
          <CheckboxField label="Key Person" value={!!c.keyPerson} onChange={(v) => update(i, { keyPerson: v })} />
        </View>
      ))}
    </View>
  );
}

export function ContainersEditor({ value, onChange }: { value: ContainerRow[]; onChange: (v: ContainerRow[]) => void }) {
  const total = value.reduce((t, c) => t + (+c.noOfContainer || 0), 0);
  return (
    <Section
      title={`Containers${total ? ` (${total})` : ""}`}
      right={<Button label="Add" icon="add" small variant="outline" onPress={() => onChange([...value, { containerType: "", noOfContainer: 1 }])} />}
    >
      {value.length === 0 ? <Text style={{ color: "#9ca3af" }}>No containers</Text> : null}
      {value.map((c, i) => (
        <View key={i} style={{ flexDirection: "row", gap: 8, alignItems: "flex-end" }}>
          <View style={{ flex: 2 }}>
            <PickerField
              label="Container Type"
              value={c.containerType}
              options={CONTAINER_TYPES}
              allowFreeText
              upper
              onChange={(v) => onChange(value.map((x, n) => (n === i ? { ...x, containerType: v } : x)))}
            />
          </View>
          <View style={{ flex: 1 }}>
            <NumberField label="No." value={c.noOfContainer} onChange={(v) => onChange(value.map((x, n) => (n === i ? { ...x, noOfContainer: v } : x)))} />
          </View>
          <View style={{ paddingBottom: 22 }}>
            <IconButton icon="trash-outline" color="#dc3545" label="Remove" onPress={() => onChange(value.filter((_, n) => n !== i))} />
          </View>
        </View>
      ))}
    </Section>
  );
}

/** syncContainerSummary(): "2*20 GP, 1*40 HC" written to noOfContainer. */
export function containerSummary(rows: ContainerRow[]): string {
  return rows
    .filter((r) => r.containerType)
    .map((r) => `${r.noOfContainer || 1}*${r.containerType}`)
    .join(", ");
}

export function BuyRateChargesEditor({ value, onChange }: { value: BuyRateCharge[]; onChange: (v: BuyRateCharge[]) => void }) {
  const total = value.reduce((t, c) => t + (parseFloat(String(c.amount)) || 0), 0);
  const upd = (i: number, p: Partial<BuyRateCharge>) => onChange(value.map((c, x) => (x === i ? { ...c, ...p } : c)));
  return (
    <Section
      title={`Charges · Total ${total.toFixed(2)}`}
      right={<Button label="Add Charge" icon="add" small variant="outline" onPress={() => onChange([...value, { chargeHead: "", basis: "", amount: "", remarks: "" }])} />}
    >
      {value.length === 0 ? <Text style={{ color: "#9ca3af" }}>No charges</Text> : null}
      {value.map((c, i) => (
        <View key={i} style={{ borderTopWidth: i ? 1 : 0, borderTopColor: "#eef0f3", paddingTop: i ? 10 : 0 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={{ fontWeight: "600", marginBottom: 6 }}>Charge {i + 1}</Text>
            <IconButton icon="trash-outline" color="#dc3545" label="Remove" onPress={() => onChange(value.filter((_, x) => x !== i))} />
          </View>
          <TextField label="Charge Head" value={c.chargeHead} onChangeText={(v) => upd(i, { chargeHead: v })} />
          <View style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ flex: 1 }}>
              <TextField label="Basis" value={c.basis} onChangeText={(v) => upd(i, { basis: v })} />
            </View>
            <View style={{ flex: 1 }}>
              <NumberField label="Amount" value={c.amount} onChange={(v) => upd(i, { amount: v })} />
            </View>
          </View>
          <TextField label="Remarks" value={c.remarks} onChangeText={(v) => upd(i, { remarks: v })} />
        </View>
      ))}
    </Section>
  );
}
