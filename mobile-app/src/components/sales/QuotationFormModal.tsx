// quotation.component.html #quotationModal:
// tabs Quotation Main / Versions (History) / Progress Updates / Attachments.

import { errorMessage, toList } from "@/api/client";
import { APPLICABLE_TO, CUSTOMER_TYPES } from "@/api/masters";
import {
  QUOTATION_STATUSES,
  asArray,
  cloneQuotation,
  getEnquiryForQuotation,
  getVersions,
  quotationSub,
  saveQuotation,
  type ContainerRow,
  type Quotation,
  type QuotationVersion,
} from "@/api/sales";
import Attachments from "@/components/shared/Attachments";
import FollowUps from "@/components/shared/FollowUps";
import QuotationShipment from "@/components/sales/QuotationShipment";
import VersionEditor from "@/components/sales/VersionEditor";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { Button, EmptyState, ErrorState, FormModal, LoadingState, RecordCard, Section, SegmentedTabs, toneFor } from "@/components/ui/kit";
import { Text, View } from "react-native";
import { SelectField, TextField } from "@/components/ui/fields";
import { MultiPickerField, PickerField, YmdField } from "@/components/ui/pickers";
import { formatDate, formatMoney } from "@/lib/format";
import { useMasters } from "@/lib/useMasters";
import { toast } from "@/store/toastStore";
import { useCallback, useEffect, useState } from "react";

type Tab = "main" | "updates" | "files" | "history";

const BLANK: Quotation = {
  customerType: "EXISTING_COMPANY", company: "", branch: "", contactName: "", email: "", designation: "",
  mobile: "", landline: "", address: "", quotationNo: "", quotationDate: "", quotationRef: "", applicableTo: [],
  quotationType: "NORMAL", salesContact: "", pricingExecutive: "", template: "", status: 1, shipmentType: "",
  placeOfReceipt: "", originPort: "", destinationPort: "", placeOfDelivery: "", packageDetails: "",
  noOfPackages: "", packageType: "", shipmentTerm: "", cargoType: "", dgCargo: false, wtUnit: "KGS",
  netWt: "", grossWt: "", chargeWt: "", overseasAgent: "", partyRef: "", cutOffDate: "", etd: "", eta: "",
  transitTime: "", pickupDeliveryTerm: "", additionalInfo1: "", additionalInfo2: "", invoiceValue: "",
  invoiceCurrency: "", noOfContainer: "", stuffingType: "", volumetricWeight: "", stackable: "", airLiner: "",
  flight: "", volumeCbm: "", liner: "", vessel: "", voyageNo: "", pickupLocation: "", deliveryLocation: "",
  description: "", remarks: "", termsConditions: "",
};

export default function QuotationFormModal(props: {
  visible: boolean;
  quotation: Quotation | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { visible, quotation, onClose, onChanged } = props;
  const { masters, reloadMasters } = useMasters();
  const [tab, setTab] = useState<Tab>("main");
  const [form, setForm] = useState<Quotation>(BLANK);
  const [containers, setContainers] = useState<ContainerRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState<"clone" | null>(null);
  const [busy, setBusy] = useState(false);

  const [versions, setVersions] = useState<QuotationVersion[]>([]);
  const [vLoading, setVLoading] = useState(false);
  const [vError, setVError] = useState<string | null>(null);
  const [editVersion, setEditVersion] = useState<QuotationVersion | null | undefined>(undefined);

  useEffect(() => {
    if (!visible) return;
    setTab("main");
    setVersions([]);
    if (quotation) {
      setForm({ ...BLANK, ...quotation, applicableTo: asArray(quotation.applicableTo), dgCargo: !!Number(quotation.dgCargo ?? 0) || quotation.dgCargo === true });
      setContainers(toList<ContainerRow>(quotation.containers));
    } else {
      setForm({ ...BLANK, quotationDate: new Date().toISOString().slice(0, 10) });
      setContainers([]);
    }
  }, [visible, quotation]);

  const loadVersions = useCallback(async () => {
    if (!form.id) return;
    setVLoading(true);
    setVError(null);
    try {
      setVersions(await getVersions(form.id));
    } catch (e) {
      setVError(errorMessage(e));
    } finally {
      setVLoading(false);
    }
  }, [form.id]);

  // The version table sits on Quotation Main; History lists the same versions.
  useEffect(() => {
    void loadVersions();
  }, [loadVersions]);

  const set = (k: string) => (v: any) => setForm((f) => ({ ...f, [k]: v }));
  const patch = (p: Partial<Quotation>) => setForm((f) => ({ ...f, ...p }));

  /** searchEnquiry(): company / email / mobile (> 3 chars) fills from a previous enquiry. */
  const autofill = async (field: "company" | "email" | "mobile", value?: string) => {
    if (form.id || !value || value.trim().length <= 3) return;
    try {
      const res = await getEnquiryForQuotation({ [field]: value.trim() });
      if (!res?.data) return;
      const data = res.data as Quotation;
      setForm((f) => ({ ...f, ...data, id: undefined, quotationNo: "", applicableTo: asArray(data.applicableTo ?? f.applicableTo) }));
      if (data.containers) setContainers(toList(data.containers));
      toast.success("Auto-filled from previous record");
    } catch {
      // nothing found
    }
  };

  const save = async () => {
    if (!`${form.company ?? ""}`.trim()) {
      toast.error("Company is required");
      return;
    }
    setSaving(true);
    try {
      const res = await saveQuotation(form, containers);
      toast.success(form.id ? "Updated Successfully..!" : "Created Successfully..!");
      onChanged();
      if (!form.id && res.data?.id) setForm((f) => ({ ...f, id: res.data!.id, quotationNo: res.data!.quotationNo ?? f.quotationNo }));
      else onClose();
    } catch (e) {
      toast.error(errorMessage(e, "Something went wrong"));
    } finally {
      setSaving(false);
    }
  };

  /** cloneQuotation(): a copy with a new number, opened in the form. */
  const runConfirm = async () => {
    if (!form.id || !confirm) return;
    setBusy(true);
    try {
      const res = await cloneQuotation({ ...form, containers });
      toast.success("Quotation cloned..!");
      setConfirm(null);
      onChanged();
      if (res.data) {
        setForm({ ...BLANK, ...res.data, applicableTo: asArray(res.data.applicableTo) });
        setContainers(toList(res.data.containers));
        setTab("main");
      }
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <FormModal
      visible={visible}
      title="QUOTATION DETAILS"
      subtitle={[form.quotationNo, form.company].filter(Boolean).join(" · ") || undefined}
      onClose={onClose}
      actionLabel="SAVE"
      onAction={() => void save()}
      busy={saving}
      tabs={
        <SegmentedTabs<Tab>
          value={tab}
          onChange={setTab}
          tabs={[
            { key: "main", label: "Quotation Main" },
            { key: "updates", label: "Progress Updates" },
            { key: "files", label: "Attachments" },
            { key: "history", label: "History" },
          ]}
        />
      }
      footer={
        <>
          <Button label="Close" small variant="outline" onPress={onClose} />
          <Button label="CLONE" icon="copy-outline" small variant="outline" disabled={!form.id} onPress={() => setConfirm("clone")} />
          <Button label="SAVE" icon="save-outline" small busy={saving} onPress={() => void save()} />
        </>
      }
    >
      {tab === "main" ? (
        <>
          <Section title="Customer Details">
            <SelectField label="Customer Type" value={form.customerType ?? "EXISTING_COMPANY"} options={CUSTOMER_TYPES} onChange={set("customerType")} />
            <TextField label="Company" required placeholder="Enter Company" value={form.company ?? ""} onChangeText={set("company")} onBlur={() => void autofill("company", form.company)} />
            <TextField label="Branch" placeholder="Branch" value={form.branch ?? ""} onChangeText={set("branch")} />
            <TextField label="Contact" placeholder="Contact" value={form.contactName ?? ""} onChangeText={set("contactName")} />
            <TextField label="Email" placeholder="Enter Email" value={form.email ?? ""} onChangeText={set("email")} keyboardType="email-address" autoCapitalize="none" onBlur={() => void autofill("email", form.email)} />
            <TextField label="Designation" placeholder="Enter Job Title" value={form.designation ?? ""} onChangeText={set("designation")} />
            <TextField label="Mobile" placeholder="81234 56789" value={form.mobile ?? ""} onChangeText={set("mobile")} keyboardType="phone-pad" onBlur={() => void autofill("mobile", form.mobile)} />
            <TextField label="Landline" placeholder="Enter Landline" value={form.landline ?? ""} onChangeText={set("landline")} keyboardType="phone-pad" />
            <TextField label="Address" placeholder="Enter Address" multiline value={form.address ?? ""} onChangeText={set("address")} />
          </Section>

          <Section title="Quotation Details">
            <TextField label="Quotation No" value={form.quotationNo ?? ""} onChangeText={() => {}} editable={false} placeholder="Auto-generated on save" />
            <YmdField label="Quotation DT" value={form.quotationDate} onChange={set("quotationDate")} />
            <TextField label="Quotation Ref" placeholder="Enter Quotation Ref" value={form.quotationRef ?? ""} onChangeText={set("quotationRef")} />
            <MultiPickerField label="Applicable To" required placeholder="---SELECT---" value={asArray(form.applicableTo)} options={APPLICABLE_TO} onChange={set("applicableTo")} />
            <SelectField label="Quotation Type" value={form.quotationType ?? "NORMAL"} options={[{ label: "Normal", value: "NORMAL" }, { label: "Detailed", value: "DETAILED" }]} onChange={set("quotationType")} />
            <PickerField label="Sales Contact" required placeholder="---SELECT---" value={form.salesContact} options={masters.salesContacts} onChange={set("salesContact")} />
            <PickerField label="Pricing Executive" placeholder="Select" value={form.pricingExecutive} options={masters.salesContacts} onChange={set("pricingExecutive")} />
            <SelectField label="Status" value={Number(form.status ?? 1)} options={QUOTATION_STATUSES} onChange={(v) => set("status")(Number(v))} />
          </Section>

          <QuotationShipment
            form={form}
            patch={patch}
            containers={containers}
            setContainers={setContainers}
            masters={masters}
            reloadMasters={() => void reloadMasters()}
          />

          <Section
            title="Quotation Version"
            right={form.id ? <Button label="ADD" icon="add-circle-outline" small variant="success" onPress={() => setEditVersion(null)} /> : null}
          >
            {!form.id ? <Text style={{ color: "#6b7280" }}>Save the quotation first, then add versions.</Text> : null}
            {vLoading ? <LoadingState /> : null}
            {vError ? <ErrorState message={vError} onRetry={() => void loadVersions()} /> : null}
            {form.id && !vLoading && !vError && versions.length === 0 ? <Text style={{ color: "#6b7280" }}>No versions yet</Text> : null}
            {versions.map((v) => (
              <RecordCard
                key={v.id}
                title={`Version ${v.versionNo ?? ""}`}
                subtitle={`${formatDate(v.versionDate)} · valid to ${formatDate(v.validityDate)}`}
                status={{ label: v.versionStatus || "DRAFT", tone: toneFor(v.versionStatus) }}
                lines={[`Gross Total ${formatMoney(v.grossTotal)}`, v.remark, v.approvedBy ? `Approved By ${v.approvedBy}` : null]}
                onPress={() => setEditVersion(v)}
              />
            ))}
          </Section>
        </>
      ) : null}

      {tab === "updates" ? (
        <FollowUps parentId={form.id} api={quotationSub} followTypes={masters.followTypes} contactNames={[form.contactName ?? ""].filter(Boolean)} onSaved={onChanged} />
      ) : null}
      {tab === "files" ? <Attachments parentId={form.id} api={quotationSub} /> : null}

      {tab === "history" ? (
        <View>
          {versions.length === 0 ? <EmptyState title="No version history" /> : null}
          {versions.map((v) => (
            <RecordCard
              key={v.id}
              title={`Version ${v.versionNo ?? ""} · ${v.versionStatus || ""}`}
              subtitle={`Version Date ${formatDate(v.versionDate)} · Validity ${formatDate(v.validityDate)}`}
              lines={[`Gross Total ${formatMoney(v.grossTotal)}`, v.remark, v.approvedBy ? `Approved By ${v.approvedBy}` : null]}
            />
          ))}
        </View>
      ) : null}

      {form.id ? (
        <VersionEditor
          visible={editVersion !== undefined}
          quotation={form}
          version={editVersion ?? null}
          previous={versions.find((x) => x.id !== editVersion?.id) ?? null}
          containers={containers}
          onClose={() => setEditVersion(undefined)}
          onSaved={() => void loadVersions()}
        />
      ) : null}

      <ConfirmDialog
        visible={confirm !== null}
        title="Clone Quotation"
        message="Create a copy of this quotation with a new number?"
        confirmLabel="Clone"
        busy={busy}
        onCancel={() => setConfirm(null)}
        onConfirm={() => void runConfirm()}
      />
    </FormModal>
  );
}
