// Pickers bound to backend data: companies, ports, dropdown masters.

import { errorMessage } from "@/api/client";
import { getAllCompanies, type Company } from "@/api/companies";
import { markPortUsed, searchPorts } from "@/api/exports";
import { addMaster } from "@/api/masters";
import { PickerField, type PickOption } from "@/components/ui/pickers";
import { toast } from "@/store/toastStore";
import { useCallback, useEffect, useState } from "react";

/** CompanyPicker: type-ahead over Company Master; a new name can still be typed. */
export function CompanyField(props: {
  label: string;
  value: string | undefined;
  onChange: (name: string, company?: Company) => void;
  /** Only companies of this type (SHIPPER, LINER, …). */
  type?: string;
  required?: boolean;
  allowFreeText?: boolean;
}) {
  const { type } = props;
  const [list, setList] = useState<Company[]>([]);
  useEffect(() => {
    getAllCompanies()
      .then(setList)
      .catch(() => setList([]));
  }, []);

  const options: PickOption[] = list
    .filter((c) => !type || (c.companyTypes || []).includes(type))
    .map((c) => {
      const cities = (c.branches || []).map((b) => b.city).filter(Boolean).join(", ");
      return { label: c.companyName, value: c.companyName, sub: cities || undefined, raw: c };
    });

  return (
    <PickerField
      label={props.label}
      required={props.required}
      value={props.value}
      options={options}
      allowFreeText={props.allowFreeText ?? true}
      upper
      onChange={(v, o) => props.onChange(v, o?.raw as Company | undefined)}
    />
  );
}

/** PortPicker: UN/LOCODE search (port/search); stores the port's label. */
export function PortField(props: {
  label: string;
  value: string | undefined;
  onChange: (label: string) => void;
  mode?: "sea" | "air" | "";
  required?: boolean;
}) {
  const { mode = "" } = props;
  const search = useCallback(
    async (q: string): Promise<PickOption[]> => {
      const rows = await searchPorts(q, mode, 25);
      return rows.map((p) => ({
        label: p.label,
        value: p.label,
        sub: [p.locode, p.countryName, `${p.functions ?? ""}`.split(",").filter(Boolean).join(" · ")].filter(Boolean).join(" — "),
        raw: p,
      }));
    },
    [mode],
  );
  return (
    <PickerField
      label={props.label}
      required={props.required}
      value={props.value}
      search={search}
      allowFreeText
      upper
      onChange={(v, o) => {
        props.onChange(v);
        if (o?.raw?.id) markPortUsed(o.raw.id);
      }}
    />
  );
}

/** A dropdown from master/getMasters with the web's "+" (master/addMaster). */
export function MasterField(props: {
  label: string;
  value: string | undefined;
  options: string[];
  masterType?: string;
  onChange: (v: string) => void;
  onAdded?: () => void;
  required?: boolean;
}) {
  const { masterType } = props;
  return (
    <PickerField
      label={props.label}
      required={props.required}
      value={props.value}
      options={props.options}
      onChange={(v) => props.onChange(v)}
      onAdd={
        masterType
          ? async (text) => {
              try {
                await addMaster(masterType, text);
                toast.success("Option added");
                props.onAdded?.();
                return text;
              } catch (e) {
                toast.error(errorMessage(e, "Could not add"));
                throw e;
              }
            }
          : undefined
      }
    />
  );
}
