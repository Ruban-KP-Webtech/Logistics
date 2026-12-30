// A list of rows (containers, invoices, shipping bills …) with an add / edit
// sheet built from FieldDefs. Fields the mobile sheet does not show are kept
// on the row untouched, so nothing the web entered is lost on save.

import FieldGrid, { type FieldDef } from "@/components/exports/FieldGrid";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { Button, EmptyState, FormModal, IconButton, RecordCard } from "@/components/ui/kit";
import type { PickOption } from "@/components/ui/pickers";
import { toast } from "@/store/toastStore";
import { useState } from "react";
import { View } from "react-native";

export default function RowsEditor<T extends Record<string, any>>(props: {
  rows: T[];
  onChange: (rows: T[]) => void;
  fields: FieldDef[];
  /** New row defaults. */
  blank: () => T;
  title: (row: T, index: number) => string;
  lines?: (row: T) => (string | null | undefined | false)[];
  /** Return an error message to block the save. */
  validate?: (row: T, index: number, all: T[]) => string;
  /** Final touch before storing (e.g. compute local value). */
  normalize?: (row: T) => T;
  singular: string;
  readOnly?: boolean;
  dynamicOptions?: Record<string, (string | PickOption)[]>;
}) {
  const { rows, onChange, fields, singular, readOnly } = props;
  const [edit, setEdit] = useState<{ row: T; index: number } | null>(null);
  const [removeIndex, setRemoveIndex] = useState<number | null>(null);

  const save = () => {
    if (!edit) return;
    const err = props.validate?.(edit.row, edit.index, rows);
    if (err) {
      toast.error(err);
      return;
    }
    const row = props.normalize ? props.normalize(edit.row) : edit.row;
    onChange(edit.index < 0 ? [...rows, row] : rows.map((r, i) => (i === edit.index ? row : r)));
    setEdit(null);
  };

  return (
    <View>
      {!readOnly ? (
        <Button label={`Add ${singular}`} icon="add" small variant="outline" onPress={() => setEdit({ row: props.blank(), index: -1 })} style={{ alignSelf: "flex-start", marginBottom: 6 }} />
      ) : null}
      {rows.length === 0 ? <EmptyState title={`No ${singular.toLowerCase()}s`} /> : null}
      {rows.map((r, i) => (
        <RecordCard
          key={i}
          title={props.title(r, i)}
          lines={props.lines?.(r)}
          onPress={() => setEdit({ row: { ...r }, index: i })}
          right={!readOnly ? <IconButton icon="trash-outline" color="#dc3545" label={`Remove ${singular}`} onPress={() => setRemoveIndex(i)} /> : undefined}
        />
      ))}

      <FormModal
        visible={!!edit}
        title={edit && edit.index >= 0 ? `Edit ${singular}` : `Add ${singular}`}
        onClose={() => setEdit(null)}
        actionLabel={readOnly ? undefined : "OK"}
        onAction={save}
      >
        {edit ? (
          <FieldGrid
            fields={fields}
            value={edit.row}
            disabled={readOnly}
            dynamicOptions={props.dynamicOptions}
            onChange={(p) => setEdit((e) => (e ? { ...e, row: { ...e.row, ...p } } : e))}
          />
        ) : null}
      </FormModal>

      <ConfirmDialog
        visible={removeIndex !== null}
        title={`Remove ${singular}`}
        message={`Remove this ${singular.toLowerCase()}? It is removed when the booking is saved.`}
        confirmLabel="Remove"
        onCancel={() => setRemoveIndex(null)}
        onConfirm={() => {
          onChange(rows.filter((_, i) => i !== removeIndex));
          setRemoveIndex(null);
        }}
      />
    </View>
  );
}
