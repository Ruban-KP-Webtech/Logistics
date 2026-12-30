// "Progress Updates" tab shared by Leads, Enquiries and Quotations.

import { errorMessage } from "@/api/client";
import type { FollowUp } from "@/api/common";
import { Button, EmptyState, ErrorState, FormModal, LoadingState, RecordCard } from "@/components/ui/kit";
import { TextField } from "@/components/ui/fields";
import { PickerField, TimeField, YmdField } from "@/components/ui/pickers";
import { formatDate } from "@/lib/format";
import { toast } from "@/store/toastStore";
import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";

type Api = {
  getUpdates: (id: number) => Promise<FollowUp[]>;
  saveFollowUp: (parentId: number, f: FollowUp) => Promise<any>;
};

const BLANK: FollowUp = {
  followType: "", contactPerson: "", visitDate: "", nextFollowupDate: "",
  inTime: "", outTime: "", callActivity: "", nextAction: "",
};

export default function FollowUps(props: {
  parentId: number | undefined;
  api: Api;
  followTypes: string[];
  /** Contact names to offer in "Contact Person". */
  contactNames?: string[];
  /** Called after a save — the parent's next follow-up date may have changed. */
  onSaved?: () => void;
}) {
  const { parentId, api } = props;
  const [rows, setRows] = useState<FollowUp[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<FollowUp | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!parentId) return;
    setLoading(true);
    setError(null);
    try {
      setRows(await api.getUpdates(parentId));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [parentId, api]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!parentId) {
    return <EmptyState icon="save-outline" title="Save first" hint="Save the record first, then add follow-ups." />;
  }

  const save = async () => {
    if (!edit) return;
    if (!edit.followType || !edit.contactPerson || !edit.visitDate || !edit.callActivity) {
      toast.error("Please fill all required fields (*)");
      return;
    }
    setSaving(true);
    try {
      await api.saveFollowUp(parentId, edit);
      toast.success(edit.id ? "Updated Successfully..!" : "Saved Successfully..!");
      setEdit(null);
      void load();
      props.onSaved?.();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const set = (k: keyof FollowUp) => (v: string) => setEdit((f) => (f ? { ...f, [k]: v } : f));

  return (
    <View>
      <Button label="ADD" icon="add-circle-outline" variant="success" small onPress={() => setEdit({ ...BLANK })} style={{ alignSelf: "flex-end", marginBottom: 10 }} />
      {loading ? <LoadingState /> : null}
      {error ? <ErrorState message={error} onRetry={() => void load()} /> : null}
      {!loading && !error && rows.length === 0 ? <EmptyState title="No records found" /> : null}
      {rows.map((r, i) => (
        <RecordCard
          key={r.id ?? i}
          title={r.followType || "Follow-up"}
          subtitle={`Call Date ${formatDate(r.visitDate)} · Followup Date ${formatDate(r.nextFollowupDate, "—")}`}
          lines={[
            `Created By ${r.createdBy || r.created_by_name || "—"} · In ${r.inTime || "—"} · Out ${r.outTime || "—"}`,
            r.callActivity ? `Remarks: ${r.callActivity}` : null,
          ]}
          onPress={() => setEdit({ ...BLANK, ...r })}
        />
      ))}

      <FormModal
        visible={!!edit}
        title="Call Activity"
        onClose={() => setEdit(null)}
        actionLabel="Save"
        onAction={() => void save()}
        busy={saving}
      >
        {edit ? (
          <>
            <PickerField label="Follow Type" required value={edit.followType} options={props.followTypes} onChange={set("followType")} />
            <TextField label="Contact Person" required placeholder="Contact Person" value={edit.contactPerson ?? ""} onChangeText={set("contactPerson")} />
            <YmdField label="Visit Date" required value={edit.visitDate} onChange={set("visitDate")} />
            <YmdField label="Next Followup Date" value={edit.nextFollowupDate} onChange={set("nextFollowupDate")} />
            <View style={{ flexDirection: "row", gap: 10 }}>
              <View style={{ flex: 1 }}>
                <TimeField label="In Time" value={edit.inTime} onChange={set("inTime")} />
              </View>
              <View style={{ flex: 1 }}>
                <TimeField label="Out Time" value={edit.outTime} onChange={set("outTime")} />
              </View>
            </View>
            <TextField label="Call Activity" required multiline placeholder="Call activity details..." value={edit.callActivity ?? ""} onChangeText={set("callActivity")} />
            <TextField label="Next Action" multiline placeholder="Next action..." value={edit.nextAction ?? ""} onChangeText={set("nextAction")} />
          </>
        ) : null}
      </FormModal>
    </View>
  );
}
