// pages/activity-logs
import { LOG_ACTIONS, LOG_MODULES, allEmployees, fetchLogs, fullName, type Employee, type LogRow } from "@/api/admin";
import Guard from "@/components/shared/Guard";
import ListScreen from "@/components/ui/ListScreen";
import { FilterSheet, RecordCard } from "@/components/ui/kit";
import { PickerField, YmdField } from "@/components/ui/pickers";
import { formatDateTime } from "@/lib/format";
import { countFilters, usePagedList } from "@/lib/usePagedList";
import { useDebounce } from "@/lib/useDebounce";
import { useEffect, useState } from "react";

type F = { action?: string; employeeId?: string; dateFrom?: string; dateTo?: string };

export default function LogsScreen() {
  return (
    <Guard module="logs">
      <Logs />
    </Guard>
  );
}

function Logs() {
  const [search, setSearch] = useState("");
  const q = useDebounce(search, 400);
  const [module, setModule] = useState("");
  const [filters, setFilters] = useState<F>({});
  const [draft, setDraft] = useState<F>({});
  const [showFilters, setShowFilters] = useState(false);
  const [employees, setEmployees] = useState<Employee[]>([]);

  useEffect(() => {
    allEmployees().then(setEmployees).catch(() => setEmployees([]));
  }, []);

  const list = usePagedList<LogRow>((page, limit) => fetchLogs(page, limit, { ...filters, search: q, module }), [q, module, filters]);

  return (
    <>
      <ListScreen<LogRow, string>
        list={list}
        search={search}
        onSearch={setSearch}
        searchPlaceholder="Search description"
        chips={{ options: [{ label: "All", value: "" }, ...LOG_MODULES.map((m) => ({ label: m.split("_").join(" "), value: m }))], value: module, onChange: setModule }}
        onFilterPress={() => {
          setDraft(filters);
          setShowFilters(true);
        }}
        filterCount={countFilters(filters)}
        emptyTitle="No activity"
        keyOf={(r, i) => String(r.id ?? i)}
        renderItem={(r) => (
          <RecordCard
            title={`${r.action ?? ""} · ${r.module ?? ""}`}
            subtitle={r.employeeName || "—"}
            lines={[r.description, `${formatDateTime(r.createdAt)}${r.ip ? ` · ${r.ip}` : ""}`]}
          />
        )}
      />
      <FilterSheet
        visible={showFilters}
        onClose={() => setShowFilters(false)}
        onApply={() => {
          setFilters(draft);
          setShowFilters(false);
        }}
        onClear={() => {
          setDraft({});
          setFilters({});
          setShowFilters(false);
        }}
      >
        <PickerField label="Action" value={draft.action} options={LOG_ACTIONS} onChange={(v) => setDraft((d) => ({ ...d, action: v }))} />
        <PickerField
          label="Employee"
          value={draft.employeeId}
          options={employees.map((e) => ({ label: fullName(e), value: String(e.id) }))}
          onChange={(v) => setDraft((d) => ({ ...d, employeeId: v }))}
        />
        <YmdField label="From" value={draft.dateFrom} onChange={(v) => setDraft((d) => ({ ...d, dateFrom: v }))} />
        <YmdField label="To" value={draft.dateTo} onChange={(v) => setDraft((d) => ({ ...d, dateTo: v }))} />
      </FilterSheet>
    </>
  );
}
