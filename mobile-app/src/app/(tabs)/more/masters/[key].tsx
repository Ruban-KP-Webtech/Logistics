// pages/masters/master-crud — one screen for every simple master, driven by
// lib/masterConfigs.ts (copied unchanged from the Angular master-configs.ts).

import { api, errorMessage, toList } from "@/api/client";
import { getAllCompanies } from "@/api/companies";
import { getMasters } from "@/api/masters";
import Guard from "@/components/shared/Guard";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import ListScreen from "@/components/ui/ListScreen";
import { Button, EmptyState, FormModal, RecordCard } from "@/components/ui/kit";
import { CheckboxField, TextField } from "@/components/ui/fields";
import { MultiPickerField, NumberField, PickerField, YmdField } from "@/components/ui/pickers";
import { MASTER_CONFIGS, type MasterConfig, type MasterField } from "@/lib/masterConfigs";
import { toast } from "@/store/toastStore";
import { Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";

/** Master key → AuthGuard module (app.routes.ts). */
const MODULE: Record<string, string> = {
  ports: "port-master",
  vessels: "vessel-master",
  "export-charge-types": "export-charge-types",
  "quotation-charge-types": "quotation-charge-types",
  "dropdown-options": "dropdown-options",
};

export default function MasterScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const cfg = MASTER_CONFIGS[String(key)];
  if (!cfg) return <EmptyState title="Unknown master" />;
  return (
    <Guard module={MODULE[String(key)] ?? String(key)}>
      <Stack.Screen options={{ title: cfg.title }} />
      <MasterCrud cfg={cfg} />
    </Guard>
  );
}

const optList = (opts: (string | { value: string; label: string })[]) =>
  opts.map((o) => (typeof o === "string" ? { label: o, value: o } : { label: o.label, value: String(o.value) }));

function MasterCrud({ cfg }: { cfg: MasterConfig }) {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filterValue, setFilterValue] = useState("");
  const [liners, setLiners] = useState<string[]>([]);
  const [sacCodes, setSacCodes] = useState<string[]>([]);
  const [edit, setEdit] = useState<any | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<any | null>(null);

  const load = useCallback(
    async (mode: "first" | "refresh" = "first") => {
      if (mode === "refresh") setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const r = await api.call(cfg.endpoints.list, { ...(cfg.listBody || {}) });
        setRows(toList(r.data));
      } catch (e) {
        setError(errorMessage(e));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [cfg],
  );

  useEffect(() => {
    void load();
    if (cfg.fields.some((f) => f.optionsFrom === "sacCodes")) getMasters().then((m) => setSacCodes(m.sacCodes)).catch(() => {});
    if (cfg.fields.some((f) => f.optionsFrom === "liners")) getAllCompanies().then((cs) => setLiners(cs.map((c) => c.companyName))).catch(() => {});
  }, [cfg, load]);

  const cell = (row: any, c: { key: string; fmt?: (r: any) => string }) => (c.fmt ? c.fmt(row) : `${row[c.key] ?? ""}`);

  const filtered = useMemo(() => {
    const q = search.trim().toUpperCase();
    const fk = cfg.filter?.key;
    const base = fk && filterValue ? rows.filter((r) => `${r[fk] ?? ""}` === filterValue) : rows;
    if (!q) return base;
    return base.filter(
      (r) => cfg.searchKeys.some((k) => `${r[k] ?? ""}`.toUpperCase().includes(q)) || cfg.columns.some((c) => c.fmt && `${c.fmt(r)}`.toUpperCase().includes(q)),
    );
  }, [rows, search, filterValue, cfg]);

  const optsFor = (f: MasterField) => {
    const list = f.optionsFrom === "liners" ? liners : f.optionsFrom === "sacCodes" ? (sacCodes.length ? sacCodes : f.options || []) : f.options || [];
    return optList(list as any);
  };

  const openNew = () => {
    const e = JSON.parse(JSON.stringify(cfg.defaults));
    if (cfg.filter && filterValue) e[cfg.filter.key] = filterValue;
    setEdit(e);
  };

  const openEdit = (row: any) => {
    const e = { ...JSON.parse(JSON.stringify(cfg.defaults)), ...JSON.parse(JSON.stringify(row)) };
    cfg.fields.forEach((f) => {
      if (f.type === "checkbox") e[f.key] = !!e[f.key];
      if (f.type === "checkboxes" && !Array.isArray(e[f.key])) {
        try {
          e[f.key] = JSON.parse(e[f.key] || "[]");
        } catch {
          e[f.key] = [];
        }
      }
      if (e[f.key] === null || e[f.key] === undefined) e[f.key] = f.type === "checkboxes" ? [] : f.type === "checkbox" ? false : "";
      if (f.type === "select" && typeof e[f.key] === "number") e[f.key] = `${e[f.key]}`;
    });
    setEdit(e);
  };

  const save = async () => {
    if (!edit) return;
    for (const f of cfg.fields) {
      if (!f.required || (f.showIf && !f.showIf(edit))) continue;
      const v = edit[f.key];
      if (f.type === "checkboxes" ? !(v || []).length : !`${v ?? ""}`.trim()) {
        toast.error(`${f.label} is required`);
        return;
      }
    }
    setSaving(true);
    const isNew = !edit.id;
    const body: any = { ...edit };
    cfg.fields.forEach((f) => {
      if (f.showIf && !f.showIf(edit)) body[f.key] = null;
    });
    try {
      const r = await api.call(isNew ? cfg.endpoints.create : cfg.endpoints.update, body);
      toast.success(r.message || (isNew ? "Added" : "Updated"));
      setEdit(null);
      void load("refresh");
    } catch (e) {
      toast.error(errorMessage(e, "Could not save"));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    try {
      const r = cfg.endpoints.delete
        ? await api.call(cfg.endpoints.delete, { id: deleting.id })
        : await api.call(cfg.endpoints.update, { id: deleting.id, status: 2 });
      toast.success(r.message || "Deleted");
      setDeleting(null);
      setEdit(null);
      void load("refresh");
    } catch (e) {
      toast.error(errorMessage(e, "Could not delete"));
    }
  };

  const setVal = (k: string, v: any, f?: MasterField) => setEdit((e: any) => ({ ...e, [k]: f?.upper && typeof v === "string" ? v.toUpperCase() : v }));

  const renderField = (f: MasterField) => {
    if (!edit || (f.showIf && !f.showIf(edit))) return null;
    const locked = !!f.lockOnEdit && !!edit.id;
    const v = edit[f.key];
    switch (f.type) {
      case "textarea":
        return <TextField key={f.key} label={f.label} required={f.required} multiline value={v ?? ""} onChangeText={(t) => setVal(f.key, t, f)} editable={!locked} />;
      case "number":
        return <NumberField key={f.key} label={f.label} required={f.required} value={v} onChange={(t) => setVal(f.key, t)} editable={!locked} />;
      case "date":
        return <YmdField key={f.key} label={f.label} required={f.required} value={v} onChange={(t) => setVal(f.key, t)} />;
      case "checkbox":
        return <CheckboxField key={f.key} label={f.label} value={!!v} onChange={(b) => setVal(f.key, b)} />;
      case "checkboxes":
        return <MultiPickerField key={f.key} label={f.label} required={f.required} value={Array.isArray(v) ? v : []} options={optsFor(f)} onChange={(arr) => setVal(f.key, arr)} />;
      case "select":
        return (
          <PickerField key={f.key} label={f.label} required={f.required} value={v === undefined || v === null ? "" : String(v)} options={optsFor(f)} disabled={locked} onChange={(t) => setVal(f.key, t)} />
        );
      case "datalist":
        return <PickerField key={f.key} label={f.label} required={f.required} value={v} options={optsFor(f)} allowFreeText upper={f.upper} disabled={locked} onChange={(t) => setVal(f.key, t, f)} />;
      default:
        return (
          <TextField
            key={f.key}
            label={f.label}
            required={f.required}
            value={v === undefined || v === null ? "" : String(v)}
            maxLength={f.maxlength}
            placeholder={f.placeholder}
            autoCapitalize={f.upper ? "characters" : "sentences"}
            editable={!locked}
            onChangeText={(t) => setVal(f.key, t, f)}
          />
        );
    }
  };

  const titleCol = cfg.columns[0];
  const subCols = cfg.columns.slice(1, 4);

  return (
    <>
      <ListScreen<any, string>
        list={{ data: filtered, total: filtered.length, loading, refreshing, error, reload: () => void load(), refresh: () => void load("refresh") }}
        search={search}
        onSearch={setSearch}
        searchPlaceholder={`Search ${cfg.title.toLowerCase()}`}
        chips={cfg.filter ? { options: [{ label: cfg.filter.allLabel, value: "" }, ...cfg.filter.options], value: filterValue, onChange: setFilterValue } : undefined}
        onAdd={openNew}
        emptyTitle={`No ${cfg.title.toLowerCase()}`}
        keyOf={(r, i) => String(r.id ?? i)}
        renderItem={(r) => (
          <RecordCard
            title={cell(r, titleCol) || "—"}
            subtitle={subCols.map((c) => cell(r, c)).filter(Boolean).join(" · ")}
            lines={cfg.columns.slice(4).map((c) => {
              const v = cell(r, c);
              return v ? `${c.label}: ${v}` : null;
            })}
            onPress={() => openEdit(r)}
          />
        )}
      />

      <FormModal
        visible={!!edit}
        title={edit?.id ? `Edit ${cfg.singular}` : `Add ${cfg.singular}`}
        onClose={() => setEdit(null)}
        actionLabel="Save"
        onAction={() => void save()}
        busy={saving}
        footer={edit?.id ? <Button label="Delete" icon="trash-outline" small variant="danger" onPress={() => setDeleting(edit)} /> : undefined}
      >
        {cfg.fields.map(renderField)}
      </FormModal>

      <ConfirmDialog
        visible={!!deleting}
        title={`Delete ${cfg.singular}`}
        message={`Delete ${deleting?.[cfg.nameKey] ?? "this record"}?`}
        onCancel={() => setDeleting(null)}
        onConfirm={() => void confirmDelete()}
      />
    </>
  );
}
