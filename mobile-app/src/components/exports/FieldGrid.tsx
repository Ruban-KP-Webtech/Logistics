// Config-driven field list for the very wide export forms (booking, BL,
// bill). One entry per form control, rendered as the matching mobile field.

import type { Company } from "@/api/companies";
import { CompanyField, PortField } from "@/components/shared/lookups";
import { CheckboxField, SelectField, TextField } from "@/components/ui/fields";
import { NumberField, PickerField, YmdField, type PickOption } from "@/components/ui/pickers";

export type FieldDef = {
  key: string;
  label: string;
  type: "text" | "textarea" | "number" | "date" | "select" | "picker" | "company" | "port" | "checkbox" | "readonly";
  options?: (string | PickOption)[];
  /** company: only this company type; picking also stores `${key}Id`. */
  companyType?: string;
  /** port: sea / air search */
  portMode?: "sea" | "air" | "";
  upper?: boolean;
  required?: boolean;
  allowFreeText?: boolean;
  placeholder?: string;
};

export default function FieldGrid(props: {
  fields: FieldDef[];
  value: Record<string, any>;
  onChange: (patch: Record<string, any>) => void;
  disabled?: boolean;
  /** Extra option lists by field key (masters, vessels …). */
  dynamicOptions?: Record<string, (string | PickOption)[]>;
}) {
  const { fields, value, onChange, disabled, dynamicOptions = {} } = props;
  return (
    <>
      {fields.map((f) => {
        const v = value[f.key];
        const set = (x: any) => onChange({ [f.key]: x });
        const opts = dynamicOptions[f.key] ?? f.options ?? [];
        if (disabled || f.type === "readonly") {
          if (f.type === "checkbox") return <CheckboxField key={f.key} label={f.label} value={!!v} onChange={() => {}} />;
          return <TextField key={f.key} label={f.label} value={v === null || v === undefined ? "" : String(v)} onChangeText={() => {}} editable={false} multiline={f.type === "textarea"} />;
        }
        switch (f.type) {
          case "textarea":
            return <TextField key={f.key} label={f.label} required={f.required} multiline value={v ?? ""} onChangeText={set} />;
          case "number":
            return <NumberField key={f.key} label={f.label} required={f.required} value={v} onChange={set} />;
          case "date":
            return <YmdField key={f.key} label={f.label} required={f.required} value={v} onChange={set} />;
          case "select":
            return (
              <SelectField
                key={f.key}
                label={f.label}
                required={f.required}
                value={v ?? ""}
                options={opts.map((o) => (typeof o === "string" ? { label: o, value: o } : { label: o.label, value: o.value }))}
                onChange={set}
              />
            );
          case "picker":
            return <PickerField key={f.key} label={f.label} required={f.required} value={v} options={opts} allowFreeText={f.allowFreeText ?? true} upper={f.upper} onChange={set} />;
          case "company":
            return (
              <CompanyField
                key={f.key}
                label={f.label}
                required={f.required}
                type={f.companyType}
                value={v}
                onChange={(name, co?: Company) => onChange({ [f.key]: name, [`${f.key}Id`]: co?.id ?? null })}
              />
            );
          case "port":
            return <PortField key={f.key} label={f.label} required={f.required} mode={f.portMode} value={v} onChange={set} />;
          case "checkbox":
            return <CheckboxField key={f.key} label={f.label} value={!!v} onChange={set} />;
          default:
            return (
              <TextField
                key={f.key}
                label={f.label}
                required={f.required}
                value={v === null || v === undefined ? "" : String(v)}
                onChangeText={(t) => set(f.upper ? t.toUpperCase() : t)}
                autoCapitalize={f.upper ? "characters" : "sentences"}
                placeholder={f.placeholder}
              />
            );
        }
      })}
    </>
  );
}
