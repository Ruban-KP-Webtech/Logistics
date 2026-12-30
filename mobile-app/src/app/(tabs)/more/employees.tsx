// pages/employees — admin creates employees and ticks the pages each may open.
import { EMPLOYEE_STATUSES, PERMISSION_PAGES, deleteEmployee, fetchEmployees, fullName, saveEmployee, type Employee, type EmployeeForm } from "@/api/admin";
import { STRONG_PASSWORD, STRONG_PASSWORD_HINT, normalizeIsAdmin, parsePermissions } from "@/api/auth";
import { errorMessage } from "@/api/client";
import Guard from "@/components/shared/Guard";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import ContactActions from "@/components/ui/ContactActions";
import ListScreen from "@/components/ui/ListScreen";
import { Button, FormModal, RecordCard, Section, toneFor } from "@/components/ui/kit";
import { CheckboxField, SelectField, TextField } from "@/components/ui/fields";
import { pickImage, type UploadFile } from "@/lib/upload";
import { usePagedList } from "@/lib/usePagedList";
import { useDebounce } from "@/lib/useDebounce";
import { useAuthStore } from "@/store/authStore";
import { toast } from "@/store/toastStore";
import { Image } from "expo-image";
import { useMemo, useState } from "react";
import { Text, View } from "react-native";

const STATUS_CHIPS: { label: string; value: number | null }[] = [{ label: "All", value: null }, ...EMPLOYEE_STATUSES];

const BLANK: EmployeeForm = { code: "", firstname: "", lastname: "", email: "", phone: "", role: "", status: 1, is_admin: 0, password: "", confirmpassword: "" };

export default function EmployeesScreen() {
  return (
    <Guard module="employees">
      <Employees />
    </Guard>
  );
}

function Employees() {
  const isMainAdmin = useAuthStore((s) => s.isAdmin);
  const [search, setSearch] = useState("");
  const q = useDebounce(search, 400);
  const [status, setStatus] = useState<number | null>(null);
  const [edit, setEdit] = useState<EmployeeForm | null>(null);
  const [perms, setPerms] = useState<Record<string, boolean>>({});
  const [image, setImage] = useState<UploadFile | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState<number | null>(null);

  const list = usePagedList<Employee>((page, limit) => fetchEmployees(page, limit, { name: q, status }), [q, status]);

  const open = (e?: Employee) => {
    setImage(null);
    if (e) {
      setEdit({ ...BLANK, ...e, password: "", confirmpassword: "" });
      setPerms(parsePermissions(e.permissions));
    } else {
      setEdit({ ...BLANK });
      setPerms({});
    }
  };

  const set = (k: keyof EmployeeForm) => (v: any) => setEdit((e) => (e ? { ...e, [k]: v } : e));
  const groups = useMemo(() => Array.from(new Set(PERMISSION_PAGES.map((p) => p.group))), []);

  const save = async () => {
    if (!edit) return;
    const isUpdate = !!edit.id;
    if (!`${edit.firstname ?? ""}`.trim()) return toast.error("First Name is required");
    if (!`${edit.lastname ?? ""}`.trim()) return toast.error("Last Name is required");
    if (!`${edit.email ?? ""}`.trim()) return toast.error("Email is required");
    if (!`${edit.role ?? ""}`.trim()) return toast.error("Role is required");
    if (!isUpdate) {
      if (!edit.password) return toast.error("Password is required");
      if (!edit.confirmpassword) return toast.error("Confirm Password is required");
    }
    if (edit.password || edit.confirmpassword) {
      if (edit.password !== edit.confirmpassword) return toast.error("Passwords don't match!");
      if (!STRONG_PASSWORD.test(edit.password ?? "")) return toast.error(STRONG_PASSWORD_HINT);
    }
    const body: EmployeeForm = { ...edit };
    if (isUpdate && !body.password) {
      delete body.password;
      delete body.confirmpassword;
    }
    setSaving(true);
    try {
      const onlyTrue = Object.fromEntries(Object.entries(perms).filter(([, v]) => v));
      const r = await saveEmployee(body, onlyTrue, image);
      toast.success(r.message || (isUpdate ? "Updated successfully" : "Created successfully"));
      setEdit(null);
      void list.refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!deleteId) return;
    try {
      await deleteEmployee(deleteId);
      toast.success("Deleted successfully!");
      setDeleteId(null);
      setEdit(null);
      void list.refresh();
    } catch (e) {
      toast.error(errorMessage(e, "Delete failed"));
    }
  };

  const isAdminRow = normalizeIsAdmin(edit?.is_admin);

  return (
    <>
      <ListScreen<Employee, number | null>
        list={list}
        search={search}
        onSearch={setSearch}
        searchPlaceholder="Search name"
        chips={{ options: STATUS_CHIPS, value: status, onChange: setStatus }}
        onAdd={isMainAdmin ? () => open() : undefined}
        emptyTitle="No employees"
        keyOf={(e, i) => String(e.id ?? i)}
        renderItem={(e) => (
          <RecordCard
            title={fullName(e)}
            subtitle={[e.code, e.role, normalizeIsAdmin(e.is_admin) ? "Main Admin" : null].filter(Boolean).join(" · ")}
            status={{ label: Number(e.status) === 1 ? "Active" : "Inactive", tone: toneFor(e.status) }}
            lines={[e.email, e.phone]}
            footer={<ContactActions phone={e.phone} email={e.email} clientName={e.firstname} />}
            onPress={() => open(e)}
          />
        )}
      />

      <FormModal
        visible={!!edit}
        title={edit?.id ? "Edit Employee" : "Create Employee"}
        onClose={() => setEdit(null)}
        actionLabel={isMainAdmin ? "Save" : undefined}
        onAction={() => void save()}
        busy={saving}
        footer={edit?.id && isMainAdmin ? <Button label="Delete" icon="trash-outline" small variant="danger" onPress={() => setDeleteId(edit.id!)} /> : undefined}
      >
        {edit ? (
          <>
            {!isMainAdmin ? <Text style={{ color: "#b7791f", marginBottom: 10 }}>Only the main admin can create or change employees.</Text> : null}
            <Section title="Employee">
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 12 }}>
                {image?.uri || (edit.path && edit.image) ? (
                  <Image source={{ uri: image?.uri ?? `${edit.path}${edit.image}` }} style={{ width: 56, height: 56, borderRadius: 28 }} />
                ) : null}
                <Button
                  label="Photo"
                  icon="image-outline"
                  small
                  variant="outline"
                  onPress={() =>
                    void pickImage()
                      .then((f) => f && setImage(f))
                      .catch((e) => toast.error(errorMessage(e)))
                  }
                />
              </View>
              <TextField label="Code" value={edit.code ?? ""} onChangeText={set("code")} autoCapitalize="characters" />
              <TextField label="First Name" required value={edit.firstname ?? ""} onChangeText={set("firstname")} />
              <TextField label="Last Name" required value={edit.lastname ?? ""} onChangeText={set("lastname")} />
              <TextField label="Email" required value={edit.email ?? ""} onChangeText={set("email")} keyboardType="email-address" autoCapitalize="none" />
              <TextField label="Phone" value={edit.phone ?? ""} onChangeText={set("phone")} keyboardType="phone-pad" />
              <TextField label="Role" required value={edit.role ?? ""} onChangeText={set("role")} />
              <SelectField label="Status" value={Number(edit.status ?? 1)} options={EMPLOYEE_STATUSES} onChange={(v) => set("status")(Number(v))} />
              <CheckboxField label="Main admin (full access)" value={isAdminRow} onChange={(v) => set("is_admin")(v ? 1 : 0)} />
            </Section>

            <Section title={edit.id ? "Reset Password (optional)" : "Password"}>
              <TextField label="Password" required={!edit.id} value={edit.password ?? ""} onChangeText={set("password")} secureTextEntry autoCapitalize="none" />
              <TextField label="Confirm Password" required={!edit.id} value={edit.confirmpassword ?? ""} onChangeText={set("confirmpassword")} secureTextEntry autoCapitalize="none" />
              <Text style={{ color: "#6b7280", fontSize: 12 }}>{STRONG_PASSWORD_HINT}</Text>
            </Section>

            {!isAdminRow ? (
              <Section
                title="Allowed Pages"
                right={
                  <Button
                    label={PERMISSION_PAGES.every((p) => perms[p.key]) ? "Clear all" : "Select all"}
                    small
                    variant="ghost"
                    onPress={() => {
                      const all = PERMISSION_PAGES.every((p) => perms[p.key]);
                      setPerms(all ? {} : Object.fromEntries(PERMISSION_PAGES.map((p) => [p.key, true])));
                    }}
                  />
                }
              >
                {groups.map((g) => (
                  <View key={g} style={{ marginBottom: 6 }}>
                    <Text style={{ fontWeight: "700", color: "#4b5563", marginBottom: 2 }}>{g}</Text>
                    {PERMISSION_PAGES.filter((p) => p.group === g).map((p) => (
                      <CheckboxField key={p.key} label={p.label} value={!!perms[p.key]} onChange={(v) => setPerms((x) => ({ ...x, [p.key]: v }))} />
                    ))}
                  </View>
                ))}
              </Section>
            ) : (
              <Text style={{ color: "#6b7280" }}>A main admin can open every page.</Text>
            )}
          </>
        ) : null}
      </FormModal>

      <ConfirmDialog visible={deleteId !== null} title="Delete Employee" message="Delete this employee?" onCancel={() => setDeleteId(null)} onConfirm={() => void remove()} />
    </>
  );
}
