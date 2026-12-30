// pages/recycle-bin
import { RECYCLE_MODULES, emptyBin, fetchBin, purgeItem, restoreItem, type BinItem } from "@/api/admin";
import { errorMessage } from "@/api/client";
import Guard from "@/components/shared/Guard";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import ListScreen from "@/components/ui/ListScreen";
import { Button, RecordCard } from "@/components/ui/kit";
import { formatDateTime } from "@/lib/format";
import { usePagedList } from "@/lib/usePagedList";
import { useDebounce } from "@/lib/useDebounce";
import { toast } from "@/store/toastStore";
import { useState } from "react";
import { View } from "react-native";

export default function RecycleBinScreen() {
  return (
    <Guard module="recycle-bin">
      <RecycleBin />
    </Guard>
  );
}

function RecycleBin() {
  const [search, setSearch] = useState("");
  const q = useDebounce(search, 400);
  const [module, setModule] = useState("");
  const [purge, setPurge] = useState<BinItem | null>(null);
  const [emptyOpen, setEmptyOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const list = usePagedList<BinItem>((page, limit) => fetchBin(page, limit, { module, search: q }), [q, module]);
  const label = (m: string) => RECYCLE_MODULES.find((x) => x.key === m)?.label ?? m;

  const run = async (fn: () => Promise<any>, ok: string) => {
    setBusy(true);
    try {
      const r = await fn();
      toast.success(r?.message || ok);
      void list.refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <ListScreen<BinItem, string>
        list={list}
        search={search}
        onSearch={setSearch}
        searchPlaceholder="Search deleted items"
        chips={{ options: RECYCLE_MODULES.map((m) => ({ label: m.label, value: m.key })), value: module, onChange: setModule }}
        emptyTitle="Recycle bin is empty"
        header={
          list.total ? (
            <View style={{ paddingHorizontal: 12 }}>
              <Button label={`Empty ${module ? label(module) : "Bin"}`} icon="trash-bin-outline" small variant="danger" onPress={() => setEmptyOpen(true)} style={{ alignSelf: "flex-end" }} />
            </View>
          ) : null
        }
        keyOf={(x, i) => `${x.module}-${x.id}-${i}`}
        renderItem={(x) => (
          <RecordCard
            title={x.title || `#${x.id}`}
            subtitle={label(x.module)}
            lines={[x.subtitle, x.deletedAt ? `Deleted ${formatDateTime(x.deletedAt)}` : null]}
            footer={
              <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
                <Button label="Restore" icon="arrow-undo-outline" small variant="outline" disabled={busy} onPress={() => void run(() => restoreItem(x.module, x.id), "Restored")} />
                <Button label="Delete Forever" icon="trash-outline" small variant="danger" disabled={busy} onPress={() => setPurge(x)} />
              </View>
            }
          />
        )}
      />
      <ConfirmDialog
        visible={!!purge}
        title="Delete Forever"
        message={`Permanently delete "${purge?.title ?? ""}"? This cannot be undone.`}
        confirmLabel="Delete Forever"
        busy={busy}
        onCancel={() => setPurge(null)}
        onConfirm={() => {
          const p = purge!;
          setPurge(null);
          void run(() => purgeItem(p.module, p.id), "Deleted forever");
        }}
      />
      <ConfirmDialog
        visible={emptyOpen}
        title="Empty Bin"
        message={`Permanently delete every item${module ? ` in ${label(module)}` : ""} in the bin? This cannot be undone.`}
        confirmLabel="Empty Bin"
        busy={busy}
        onCancel={() => setEmptyOpen(false)}
        onConfirm={() => {
          setEmptyOpen(false);
          void run(() => emptyBin(module), "Bin emptied");
        }}
      />
    </>
  );
}
