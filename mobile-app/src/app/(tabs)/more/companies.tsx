// pages/company-master + components/company-form
import { errorMessage } from "@/api/client";
import {
  COMPANY_TYPES,
  blankBranch,
  blankCompany,
  companyTypeLabel,
  deleteCompany,
  getCompanies,
  saveCompany,
  validateCompany,
  type Branch,
  type Company,
} from "@/api/companies";
import Guard from "@/components/shared/Guard";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import ContactActions from "@/components/ui/ContactActions";
import ListScreen from "@/components/ui/ListScreen";
import { Button, ChipRow, FormModal, IconButton, RecordCard, Section } from "@/components/ui/kit";
import { CheckboxField, TextField } from "@/components/ui/fields";
import { usePagedList } from "@/lib/usePagedList";
import { useDebounce } from "@/lib/useDebounce";
import { toast } from "@/store/toastStore";
import { useState } from "react";
import { Text, View } from "react-native";

const TYPE_CHIPS = [{ label: "All", value: "" }, ...COMPANY_TYPES.map((t) => ({ label: t.label, value: t.key }))];

export default function CompaniesScreen() {
  return (
    <Guard module="companies">
      <Companies />
    </Guard>
  );
}

function Companies() {
  const [search, setSearch] = useState("");
  const q = useDebounce(search, 400);
  const [type, setType] = useState("");
  const [edit, setEdit] = useState<Company | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const list = usePagedList<Company>(
    (page, limit) => getCompanies({ search: q, type, includeInactive: true, limit, offset: (page - 1) * limit }),
    [q, type],
  );

  const open = (c?: Company) => {
    setFormError("");
    setEdit(
      c
        ? {
            ...c,
            companyTypes: [...(c.companyTypes || [])],
            companyCategory: c.companyCategory || "DOMESTIC",
            branches: (c.branches?.length ? c.branches : [blankBranch(true)]).map((b) => ({ ...b })),
          }
        : blankCompany(type || undefined),
    );
  };

  const setCo = (p: Partial<Company>) => setEdit((e) => (e ? { ...e, ...p } : e));
  const setBranch = (i: number, p: Partial<Branch>) => setEdit((e) => (e ? { ...e, branches: e.branches.map((b, x) => (x === i ? { ...b, ...p } : b)) } : e));
  const overseas = edit?.companyCategory === "OVERSEAS";

  /** setCategory(): INDIA as country only makes sense for domestic. */
  const setCategory = (cat: "DOMESTIC" | "OVERSEAS") =>
    setEdit((e) =>
      e
        ? {
            ...e,
            companyCategory: cat,
            branches: e.branches.map((b) => {
              const c = `${b.country || ""}`.trim().toUpperCase();
              if (cat === "OVERSEAS" && c === "INDIA") return { ...b, country: "" };
              if (cat === "DOMESTIC" && !c) return { ...b, country: "INDIA" };
              return b;
            }),
          }
        : e,
    );

  const save = async () => {
    if (!edit) return;
    const err = validateCompany(edit);
    setFormError(err);
    if (err) return;
    setSaving(true);
    try {
      const r = await saveCompany(edit);
      toast.success(r.message || "Company saved");
      setEdit(null);
      void list.refresh();
    } catch (e) {
      setFormError(errorMessage(e, "Could not save"));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!edit?.id) return;
    try {
      const r = await deleteCompany(edit.id);
      toast.success(r.message || "Deleted");
      setConfirmDelete(false);
      setEdit(null);
      void list.refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <>
      <ListScreen<Company, string>
        list={list}
        search={search}
        onSearch={setSearch}
        searchPlaceholder="Search company / city / GSTIN"
        chips={{ options: TYPE_CHIPS, value: type, onChange: setType }}
        onAdd={() => open()}
        emptyTitle="No companies"
        keyOf={(c, i) => String(c.id ?? i)}
        renderItem={(c) => {
          const def = c.branches?.find((b) => b.isDefault) ?? c.branches?.[0];
          return (
            <RecordCard
              title={c.companyName}
              subtitle={(c.companyTypes || []).map(companyTypeLabel).join(", ")}
              status={{ label: c.isActive === false || Number(c.isActive) === 0 ? "Inactive" : "Active", tone: c.isActive === false || Number(c.isActive) === 0 ? "red" : "green" }}
              lines={[
                (c.branches || []).map((b) => b.city).filter(Boolean).join(", ") || null,
                def ? [def.gstin || def.vatNo, def.contactPerson].filter(Boolean).join(" · ") || null : null,
              ]}
              footer={def?.phone || def?.email ? <ContactActions phone={def.phone} email={def.email} clientName={def.contactPerson} /> : null}
              onPress={() => open(c)}
            />
          );
        }}
      />

      <FormModal
        visible={!!edit}
        title={edit?.id ? "Edit Company" : "Add Company"}
        onClose={() => setEdit(null)}
        actionLabel="Save"
        onAction={() => void save()}
        busy={saving}
        footer={edit?.id ? <Button label="Delete" icon="trash-outline" small variant="danger" onPress={() => setConfirmDelete(true)} /> : undefined}
      >
        {edit ? (
          <>
            {formError ? <Text style={{ color: "#dc3545", marginBottom: 10 }}>{formError}</Text> : null}
            <Section title="Company">
              <TextField label="Company Name" required value={edit.companyName} onChangeText={(v) => setCo({ companyName: v.toUpperCase() })} autoCapitalize="characters" />
              <TextField label="Company Code" value={edit.companyCode ?? ""} onChangeText={(v) => setCo({ companyCode: v.toUpperCase() })} autoCapitalize="characters" />
              <Text style={{ color: "#6b7280", fontSize: 13, marginBottom: 6 }}>Company Type *</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4, marginBottom: 8 }}>
                {COMPANY_TYPES.map((t) => (
                  <View key={t.key} style={{ width: "50%" }}>
                    <CheckboxField
                      label={t.label}
                      value={edit.companyTypes.includes(t.key)}
                      onChange={(on) => setCo({ companyTypes: on ? [...edit.companyTypes, t.key] : edit.companyTypes.filter((x) => x !== t.key) })}
                    />
                  </View>
                ))}
              </View>
              <ChipRow
                options={[
                  { label: "Domestic (GSTIN)", value: "DOMESTIC" as const },
                  { label: "Overseas (VAT No)", value: "OVERSEAS" as const },
                ]}
                value={edit.companyCategory}
                onChange={setCategory}
              />
              <TextField label="PAN No" value={edit.panNo ?? ""} onChangeText={(v) => setCo({ panNo: v.toUpperCase() })} autoCapitalize="characters" />
              <TextField label="Website" value={edit.website ?? ""} onChangeText={(v) => setCo({ website: v })} autoCapitalize="none" keyboardType="url" />
              <TextField label="Remarks" multiline value={edit.remarks ?? ""} onChangeText={(v) => setCo({ remarks: v })} />
              <CheckboxField label="Active" value={edit.isActive !== false && Number(edit.isActive) !== 0} onChange={(v) => setCo({ isActive: v })} />
            </Section>

            <Section
              title={`Branches (${edit.branches.length})`}
              right={<Button label="Add Branch" icon="add" small variant="outline" onPress={() => setCo({ branches: [...edit.branches, blankBranch(!edit.branches.length, overseas)] })} />}
            >
              {edit.branches.map((b, i) => (
                <View key={i} style={{ borderTopWidth: i ? 1 : 0, borderTopColor: "#eef0f3", paddingTop: i ? 10 : 0, marginBottom: 6 }}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                    <CheckboxField label={b.isDefault ? "Default branch" : "Set as default"} value={!!b.isDefault} onChange={() => setCo({ branches: edit.branches.map((x, n) => ({ ...x, isDefault: n === i })) })} />
                    <IconButton
                      icon="trash-outline"
                      color="#dc3545"
                      label="Remove branch"
                      onPress={() => {
                        const wasDefault = b.isDefault;
                        const rest = edit.branches.filter((_, n) => n !== i);
                        if (wasDefault && rest.length) rest[0] = { ...rest[0], isDefault: true };
                        setCo({ branches: rest });
                      }}
                    />
                  </View>
                  <TextField label="City" required value={b.city} onChangeText={(v) => setBranch(i, { city: v.toUpperCase() })} autoCapitalize="characters" />
                  <TextField label="State" value={b.state} onChangeText={(v) => setBranch(i, { state: v.toUpperCase() })} autoCapitalize="characters" />
                  <TextField label="Country" value={b.country} onChangeText={(v) => setBranch(i, { country: v.toUpperCase() })} autoCapitalize="characters" />
                  <TextField label="Address" multiline value={b.address} onChangeText={(v) => setBranch(i, { address: v })} />
                  <TextField label="Pincode" value={b.pincode} onChangeText={(v) => setBranch(i, { pincode: v })} keyboardType="number-pad" />
                  {overseas ? (
                    <TextField label="VAT No" value={b.vatNo} onChangeText={(v) => setBranch(i, { vatNo: v.toUpperCase() })} autoCapitalize="characters" />
                  ) : (
                    <TextField
                      label="GSTIN"
                      value={b.gstin}
                      maxLength={15}
                      autoCapitalize="characters"
                      onChangeText={(v) => {
                        // onGstin(): chars 3-12 = PAN → fill PAN when empty
                        const g = v.toUpperCase().replace(/\s/g, "");
                        setBranch(i, { gstin: g });
                        if (g.length === 15 && !edit.panNo) setCo({ panNo: g.slice(2, 12) });
                      }}
                    />
                  )}
                  <TextField label="Contact Person" value={b.contactPerson} onChangeText={(v) => setBranch(i, { contactPerson: v })} />
                  <TextField label="Phone" value={b.phone} onChangeText={(v) => setBranch(i, { phone: v })} keyboardType="phone-pad" />
                  <TextField label="Email" value={b.email} onChangeText={(v) => setBranch(i, { email: v })} keyboardType="email-address" autoCapitalize="none" />
                </View>
              ))}
            </Section>
          </>
        ) : null}
      </FormModal>

      <ConfirmDialog visible={confirmDelete} title="Delete Company" message="Move this company to the Recycle Bin?" onCancel={() => setConfirmDelete(false)} onConfirm={() => void remove()} />
    </>
  );
}
