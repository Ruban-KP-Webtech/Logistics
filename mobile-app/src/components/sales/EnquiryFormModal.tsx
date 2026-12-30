// enquiry.component.html #enquiryModal: tabs Enquiry Main / Progress Updates / Attachments.

import { attachmentUrl } from "@/api/common";
import { errorMessage, toList } from "@/api/client";
import { APPLICABLE_TO, CUSTOMER_TYPES, PROSPECTS, opts } from "@/api/masters";
import {
  ENQUIRY_STATUSES,
  asArray,
  convertEnquiryToQuotation,
  deleteEnquiries,
  enquirySub,
  getLeadForEnquiry,
  saveEnquiry,
  uploadEnquiryBusinessCard,
  type ContainerRow,
  type Enquiry,
} from "@/api/sales";
import Attachments from "@/components/shared/Attachments";
import FollowUps from "@/components/shared/FollowUps";
import ShipmentFields from "@/components/sales/ShipmentFields";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { Button, FormModal, Section, SegmentedTabs } from "@/components/ui/kit";
import { SelectField, TextField } from "@/components/ui/fields";
import { MultiPickerField, PickerField, YmdField } from "@/components/ui/pickers";
import { pickCameraPhoto, pickImage } from "@/lib/upload";
import { useMasters } from "@/lib/useMasters";
import { toast } from "@/store/toastStore";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";

type Tab = "main" | "updates" | "files";

const BLANK: Enquiry = {
  customerType: "EXISTING_COMPANY", company: "", branch: "", contactName: "", designation: "", phone: "",
  landline: "", email: "", address: "", enquiryNo: "", enquiryDate: "", responseCutoffDate: "",
  applicableTo: [], enquiryProspect: "", salesContact: "", quotationSent: "", template: "", shipmentType: "",
  placeOfReceipt: "", originPort: "", destinationPort: "", placeOfDelivery: "", noOfContainer: "",
  packageDetails: "", cargoType: "", dgCargo: false, noOfPackages: "", packageType: "", shipmentTerm: "",
  wtUnit: "KGS", netWt: "", grossWt: "", chargeWt: "", invoiceValue: "", invoiceCurrency: "",
  pickupLocation: "", deliveryLocation: "", description: "", remarks: "", status: 1,
};

export default function EnquiryFormModal(props: {
  visible: boolean;
  enquiry: Enquiry | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { visible, enquiry, onClose, onChanged } = props;
  const { masters, reloadMasters } = useMasters();
  const [tab, setTab] = useState<Tab>("main");
  const [form, setForm] = useState<Enquiry>(BLANK);
  const [containers, setContainers] = useState<ContainerRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState<"delete" | "convert" | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setTab("main");
    if (enquiry) {
      setForm({ ...BLANK, ...enquiry, applicableTo: asArray(enquiry.applicableTo), dgCargo: !!Number(enquiry.dgCargo ?? 0) || enquiry.dgCargo === true });
      setContainers(toList<ContainerRow>(enquiry.containers));
    } else {
      setForm({ ...BLANK, enquiryDate: new Date().toISOString().slice(0, 10) });
      setContainers([]);
    }
  }, [visible, enquiry]);

  const set = (k: string) => (v: any) => setForm((f) => ({ ...f, [k]: v }));
  const patch = (p: Partial<Enquiry>) => setForm((f) => ({ ...f, ...p }));

  /** searchLead(): typing company / email / mobile (> 3 chars) fills from a previous lead. */
  const autofill = async (field: "company" | "email" | "mobile", value?: string) => {
    if (form.id || !value || value.trim().length <= 3) return;
    try {
      const res = await getLeadForEnquiry({ [field]: value.trim() });
      if (!res?.data) return;
      const data = res.data as Enquiry;
      setForm((f) => ({ ...f, ...data, id: undefined, enquiryNo: "", applicableTo: asArray(data.applicableTo ?? f.applicableTo) }));
      if (data.containers) setContainers(toList(data.containers));
      toast.success("Auto-filled from previous record");
    } catch {
      // nothing found — keep what was typed
    }
  };

  const save = async () => {
    if (!`${form.company ?? ""}`.trim()) {
      toast.error("Company is required");
      return;
    }
    setSaving(true);
    try {
      const res = await saveEnquiry(form, containers);
      toast.success(form.id ? "Updated Successfully..!" : "Created Successfully..!");
      onChanged();
      if (!form.id && res.data?.id) setForm((f) => ({ ...f, id: res.data!.id, enquiryNo: res.data!.enquiryNo ?? f.enquiryNo }));
      else onClose();
    } catch (e) {
      toast.error(errorMessage(e, "Something went wrong"));
    } finally {
      setSaving(false);
    }
  };

  const businessCard = async (from: "camera" | "library") => {
    if (!form.id) {
      toast.error("Save the enquiry first, then upload the business card.");
      return;
    }
    try {
      const file = from === "camera" ? await pickCameraPhoto() : await pickImage();
      if (!file) return;
      const res = await uploadEnquiryBusinessCard(form.id, file);
      toast.success("Business card uploaded..!");
      const card = res.data?.businessCard ?? res.meta?.filename;
      if (card) setForm((f) => ({ ...f, businessCard: card }));
      onChanged();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const runConfirm = async () => {
    if (!form.id || !confirm) return;
    setBusy(true);
    try {
      if (confirm === "delete") {
        await deleteEnquiries([form.id]);
        toast.success("Deleted successfully");
      } else {
        const res = await convertEnquiryToQuotation(form.id);
        toast.success(res.message || "Converted to quotation");
      }
      setConfirm(null);
      onChanged();
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const cardUrl = attachmentUrl({ path: form.path, filename: form.businessCard });

  return (
    <FormModal
      visible={visible}
      title={form.id ? form.enquiryNo || "Enquiry" : "New Enquiry"}
      subtitle={form.company || undefined}
      onClose={onClose}
      actionLabel={tab === "main" ? "Save" : undefined}
      onAction={() => void save()}
      busy={saving}
      tabs={
        <SegmentedTabs<Tab>
          value={tab}
          onChange={setTab}
          tabs={[
            { key: "main", label: "Enquiry Main" },
            { key: "updates", label: "Progress Updates" },
            { key: "files", label: "Attachments" },
          ]}
        />
      }
      footer={
        form.id && tab === "main" ? (
          <>
            <Button label="Convert to Quotation" icon="swap-horizontal" variant="success" small onPress={() => setConfirm("convert")} disabled={Number(form.status) === 3} />
            <Button label="Delete" icon="trash-outline" variant="danger" small onPress={() => setConfirm("delete")} />
          </>
        ) : undefined
      }
    >
      {tab === "main" ? (
        <>
          <Section title="Customer">
            <SelectField label="Customer Type" value={form.customerType ?? ""} options={CUSTOMER_TYPES} onChange={set("customerType")} />
            <TextField label="Company" required value={form.company ?? ""} onChangeText={set("company")} onBlur={() => void autofill("company", form.company)} autoCapitalize="characters" />
            <TextField label="Branch" value={form.branch ?? ""} onChangeText={set("branch")} />
            <TextField label="Contact Name" value={form.contactName ?? ""} onChangeText={set("contactName")} />
            <TextField label="Designation" value={form.designation ?? ""} onChangeText={set("designation")} />
            <TextField label="Mobile" value={form.phone ?? ""} onChangeText={set("phone")} keyboardType="phone-pad" onBlur={() => void autofill("mobile", form.phone)} />
            <TextField label="Landline" value={form.landline ?? ""} onChangeText={set("landline")} keyboardType="phone-pad" />
            <TextField label="Email" value={form.email ?? ""} onChangeText={set("email")} keyboardType="email-address" autoCapitalize="none" onBlur={() => void autofill("email", form.email)} />
            <TextField label="Address" multiline value={form.address ?? ""} onChangeText={set("address")} />
          </Section>

          <Section title="Enquiry">
            <TextField label="Enquiry No" value={form.enquiryNo ?? ""} onChangeText={() => {}} editable={false} placeholder="Auto-generated on save" />
            <YmdField label="Enquiry Date" value={form.enquiryDate} onChange={set("enquiryDate")} />
            <YmdField label="Response Cutoff Date" value={form.responseCutoffDate} onChange={set("responseCutoffDate")} />
            <MultiPickerField label="Applicable To" value={asArray(form.applicableTo)} options={APPLICABLE_TO} onChange={set("applicableTo")} />
            <SelectField label="Enquiry Prospect" value={form.enquiryProspect ?? ""} options={opts(PROSPECTS)} onChange={set("enquiryProspect")} />
            <PickerField label="Sales Contact" value={form.salesContact} options={masters.salesContacts} allowFreeText onChange={set("salesContact")} />
            <SelectField label="Quotation Sent" value={form.quotationSent ?? ""} options={[{ label: "Yes", value: "YES" }, { label: "No", value: "NO" }]} onChange={set("quotationSent")} />
            <PickerField label="Template" value={form.template} options={masters.templates} onChange={set("template")} />
            <SelectField label="Status" value={Number(form.status ?? 1)} options={ENQUIRY_STATUSES} onChange={(v) => set("status")(Number(v))} />
          </Section>

          <ShipmentFields
            form={form}
            set={set}
            patch={patch}
            containers={containers}
            setContainers={setContainers}
            masters={masters}
            reloadMasters={() => void reloadMasters()}
          />

          <Section title="Business Card">
            {form.id ? (
              <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
                <Button label="Camera" icon="camera-outline" small variant="outline" onPress={() => void businessCard("camera")} />
                <Button label="Gallery" icon="image-outline" small variant="outline" onPress={() => void businessCard("library")} />
                {cardUrl ? <Button label="View" icon="eye-outline" small variant="ghost" onPress={() => void WebBrowser.openBrowserAsync(cardUrl)} /> : null}
              </View>
            ) : (
              <Text style={{ color: "#6b7280" }}>Save the enquiry first, then upload the business card.</Text>
            )}
          </Section>
        </>
      ) : null}

      {tab === "updates" ? (
        <FollowUps parentId={form.id} api={enquirySub} followTypes={masters.followTypes} contactNames={[form.contactName ?? ""].filter(Boolean)} onSaved={onChanged} />
      ) : null}
      {tab === "files" ? <Attachments parentId={form.id} api={enquirySub} /> : null}

      <ConfirmDialog
        visible={confirm !== null}
        title={confirm === "delete" ? "Delete Enquiry" : "Convert to Quotation"}
        message={
          confirm === "delete"
            ? "Move this enquiry to the Recycle Bin?"
            : `Convert ${form.company || "this enquiry"} into a Quotation? The company, contact and prospect details will be carried over.`
        }
        confirmLabel={confirm === "delete" ? "Delete" : "Convert"}
        busy={busy}
        onCancel={() => setConfirm(null)}
        onConfirm={() => void runConfirm()}
      />
    </FormModal>
  );
}
