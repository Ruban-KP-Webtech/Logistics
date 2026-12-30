// leads.component.html #leadModal — "LEAD COMPANY DETAILS".
// Same layout as the web: the lead fields at the top, then the tabs
// Main (Address Details + Contact) / Progress Updates / Attachments,
// and the footer Close · View Card · Upload Business Card · Save.

import { attachmentUrl } from "@/api/common";
import { errorMessage, toList } from "@/api/client";
import { defaultBranch } from "@/api/companies";
import { APPLICABLE_TO, MASTER_TYPE, PROSPECTS, addMaster, opts } from "@/api/masters";
import {
  LEAD_FORM_STATUSES,
  asArray,
  blankContact,
  leadSub,
  saveLead,
  uploadLeadBusinessCard,
  type Lead,
  type LeadContact,
} from "@/api/sales";
import Attachments from "@/components/shared/Attachments";
import { ContactsEditor } from "@/components/shared/editors";
import FollowUps from "@/components/shared/FollowUps";
import { CompanyField, MasterField } from "@/components/shared/lookups";
import { Button, FormModal, Section, SegmentedTabs } from "@/components/ui/kit";
import { SelectField, TextField } from "@/components/ui/fields";
import { MultiPickerField, PickerField } from "@/components/ui/pickers";
import { COUNTRIES, matchCountry } from "@/lib/countries";
import { pickCameraPhoto, pickDocument, pickImage, type UploadFile } from "@/lib/upload";
import { useMasters } from "@/lib/useMasters";
import { toast } from "@/store/toastStore";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useRef, useState } from "react";
import { ActionSheetIOS, Alert, Platform, View } from "react-native";

type Tab = "main" | "updates" | "files";

const BLANK: Lead = {
  companyName: "", salesContact: "", domesticOverseas: "", serviceType: [], applicableTo: [],
  companyProfile: "", address: "", city: "", state: "", country: "", pinCode: "", website: "",
  prospect: "", leadSource: "", cargoType: "", nextFollowupDate: "", path: "", businessCard: "", status: 1,
};

export default function LeadFormModal(props: {
  visible: boolean;
  lead: Lead | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { visible, lead, onClose, onChanged } = props;
  const { masters, reloadMasters } = useMasters();
  const [tab, setTab] = useState<Tab>("main");
  const [form, setForm] = useState<Lead>(BLANK);
  const [contacts, setContacts] = useState<LeadContact[]>([]);
  const [saving, setSaving] = useState(false);
  const [uploadingCard, setUploadingCard] = useState(false);
  /** company whose details are already in the form (reopening doesn't re-fill the address) */
  const pickedCompany = useRef("");

  useEffect(() => {
    if (!visible) return;
    setTab("main");
    if (lead) {
      setForm({ ...BLANK, ...lead, serviceType: asArray(lead.serviceType), applicableTo: asArray(lead.applicableTo) });
      setContacts(toList<LeadContact>(lead.contacts).map((c) => ({ ...blankContact(), ...c, countryCode: c.countryCode || "+91" })));
      pickedCompany.current = `${lead.companyName || ""}`.trim().toUpperCase();
    } else {
      setForm({ ...BLANK });
      setContacts([]);
      pickedCompany.current = "";
    }
  }, [visible, lead]);

  const set = <K extends keyof Lead>(k: K) => (v: Lead[K]) => setForm((f) => ({ ...f, [k]: v }));

  /** upsertLead(): top fields + address + contacts in one payload; the modal closes after saving. */
  const save = async () => {
    if (!`${form.companyName ?? ""}`.trim()) {
      toast.error("Company Name is required");
      return;
    }
    setSaving(true);
    try {
      await saveLead(form, contacts);
      toast.success(form.id ? "Updated Successfully..!" : "Created Successfully..!");
      onChanged();
      onClose();
    } catch (e) {
      toast.error(errorMessage(e, "Something went wrong"));
    } finally {
      setSaving(false);
    }
  };

  const uploadCard = async (file: UploadFile | null) => {
    if (!file || !form.id) return;
    setUploadingCard(true);
    try {
      const res = await uploadLeadBusinessCard(form.id, file);
      toast.success("Business card uploaded..!");
      const card = res.data?.businessCard ?? res.meta?.filename;
      if (card) setForm((f) => ({ ...f, businessCard: card, path: res.data?.path ?? f.path }));
      onChanged();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setUploadingCard(false);
    }
  };

  /** UPLOAD BUSINESS CARD (accept image/*,.pdf): camera, photo or file. */
  const chooseCard = () => {
    if (!form.id) {
      toast.error("Save the lead first, then upload the business card.");
      return;
    }
    // iOS can't show the picker while the menu is still closing — it just
    // doesn't open. Wait for the menu to go away first.
    const run = (fn: () => Promise<UploadFile | null>) => () => {
      setTimeout(() => {
        fn()
          .then(uploadCard)
          .catch((e) => {
            console.warn("[business card] picker failed", e);
            toast.error(errorMessage(e, "Could not open the picker"));
          });
      }, 600);
    };
    const choices = [
      { text: "Take Photo", onPress: run(pickCameraPhoto) },
      { text: "Choose Photo", onPress: run(pickImage) },
      { text: "Choose File (PDF / image)", onPress: run(pickDocument) },
    ];
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        { title: "Upload Business Card", options: [...choices.map((c) => c.text), "Cancel"], cancelButtonIndex: choices.length },
        (i) => choices[i]?.onPress(),
      );
    } else {
      Alert.alert("Upload Business Card", undefined, [...choices, { text: "Cancel", style: "cancel" }]);
    }
  };

  const addServiceType = async (name: string) => {
    try {
      await addMaster(MASTER_TYPE.serviceType, name);
      toast.success("Service Type added..!");
      await reloadMasters();
      return name;
    } catch (e) {
      toast.error(errorMessage(e, "Could not add option"));
      throw e;
    }
  };

  const cardUrl = form.businessCard ? attachmentUrl({ path: form.path, filename: form.businessCard }) : "";

  return (
    <FormModal
      visible={visible}
      title="LEAD COMPANY DETAILS"
      subtitle={form.id ? form.companyName : undefined}
      onClose={onClose}
      actionLabel="SAVE"
      onAction={() => void save()}
      busy={saving}
      footer={
        <>
          <Button label="Close" small variant="outline" onPress={onClose} />
          {cardUrl ? <Button label="VIEW CARD" icon="image-outline" small variant="outline" onPress={() => void WebBrowser.openBrowserAsync(cardUrl)} /> : null}
          <Button label="UPLOAD BUSINESS CARD" icon="cloud-upload-outline" small variant="outline" busy={uploadingCard} onPress={chooseCard} />
          <Button label="SAVE" icon="save-outline" small busy={saving} onPress={() => void save()} />
        </>
      }
    >
      {/* ===== Top lead fields ===== */}
      <Section>
        <CompanyField
          label="Company Name"
          required
          value={form.companyName}
          onChange={(name, co) => {
            if (!co) {
              set("companyName")(name); // typed name not in the master: keep what was typed
              return;
            }
            // onCompanyPicked(): fill the address and add the default branch's contact person.
            if (`${co.companyName}`.toUpperCase() === pickedCompany.current) return;
            pickedCompany.current = `${co.companyName}`.toUpperCase();
            const br = defaultBranch(co);
            setForm((f) => ({
              ...f,
              companyName: co.companyName,
              website: co.website || f.website || "",
              address: br.address || "",
              city: br.city || "",
              state: br.state || "",
              country: matchCountry(br.country) || f.country || "",
              pinCode: br.pincode || "",
            }));
            const person = `${br.contactPerson || ""}`.trim();
            if (person && !contacts.some((x) => `${x.name || ""}`.trim().toUpperCase() === person.toUpperCase())) {
              setContacts((cs) => [...cs, { ...blankContact(!cs.length), name: person, phone: br.phone || "", email: br.email || "" }]);
            }
          }}
        />
        <MasterField label="Cargo Type" value={form.cargoType} options={masters.cargoTypes} masterType={MASTER_TYPE.cargoType} onChange={set("cargoType")} onAdded={() => void reloadMasters()} />
        <MultiPickerField
          label="Service Type"
          placeholder="---SELECT---"
          value={asArray(form.serviceType)}
          options={masters.serviceTypes}
          onAdd={addServiceType}
          onChange={set("serviceType")}
        />
        <SelectField label="Prospect" value={form.prospect ?? ""} options={[{ label: "---SELECT---", value: "" }, ...opts(PROSPECTS).map((o) => ({ ...o, label: o.label.charAt(0) + o.label.slice(1).toLowerCase() }))]} onChange={set("prospect")} />
        <TextField label="Website" placeholder="Enter Website" value={form.website ?? ""} onChangeText={set("website")} autoCapitalize="none" keyboardType="url" />
        <MasterField label="Lead Source" value={form.leadSource} options={masters.leadSources} masterType={MASTER_TYPE.leadSource} onChange={set("leadSource")} onAdded={() => void reloadMasters()} />
        <MultiPickerField label="Applicable To" placeholder="---SELECT---" value={asArray(form.applicableTo)} options={APPLICABLE_TO} onChange={set("applicableTo")} />
        <PickerField label="Sales Contact" placeholder="---SELECT---" value={form.salesContact} options={masters.salesContacts} onChange={set("salesContact")} />
        <SelectField label="Status" value={Number(form.status ?? 1)} options={LEAD_FORM_STATUSES} onChange={(v) => set("status")(Number(v))} />
        <TextField label="Company Profile" placeholder="Enter Company Profile" multiline value={form.companyProfile ?? ""} onChangeText={set("companyProfile")} />
      </Section>

      {/* ===== Tabs ===== */}
      <SegmentedTabs<Tab>
        value={tab}
        onChange={setTab}
        tabs={[
          { key: "main", label: "Main" },
          { key: "updates", label: "Progress Updates" },
          { key: "files", label: "Attachments" },
        ]}
      />
      <View style={{ height: 12 }} />

      {tab === "main" ? (
        <>
          <Section title="Address Details">
            <TextField label="Address" placeholder="Enter Address" multiline value={form.address ?? ""} onChangeText={set("address")} />
            <TextField label="City" placeholder="Enter City" value={form.city ?? ""} onChangeText={set("city")} />
            <TextField label="State" placeholder="Enter State" value={form.state ?? ""} onChangeText={set("state")} />
            <PickerField label="Country" placeholder="---SELECT---" value={form.country} options={COUNTRIES} onChange={set("country")} />
            <TextField label="Pin Code" placeholder="Enter Pin Code" value={form.pinCode ?? ""} onChangeText={set("pinCode")} />
          </Section>
          <Section title="Contact">
            <ContactsEditor value={contacts} onChange={setContacts} />
          </Section>
        </>
      ) : null}

      {tab === "updates" ? <FollowUps parentId={form.id} api={leadSub} followTypes={masters.followTypes} onSaved={onChanged} /> : null}
      {tab === "files" ? <Attachments parentId={form.id} api={leadSub} /> : null}
    </FormModal>
  );
}
