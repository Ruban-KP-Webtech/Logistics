import { getMasters, type Masters } from "@/api/masters";
import { useCallback, useEffect, useState } from "react";

const EMPTY: Masters = {
  leadSources: [], cargoTypes: [], serviceTypes: [], templates: [], followTypes: [],
  shipmentTypes: [], packageTypes: [], shipmentTerms: [], packageDetails: [], sacCodes: [],
  salesContacts: [],
};

/** loadMasters() — the dropdown lists every sales form uses. */
export function useMasters() {
  const [masters, setMasters] = useState<Masters>(EMPTY);
  const reload = useCallback(async (force = true) => {
    try {
      setMasters(await getMasters(force));
    } catch {
      // dropdowns stay empty; typing a value is still allowed
    }
  }, []);
  useEffect(() => {
    void reload(false);
  }, [reload]);
  return { masters, reloadMasters: reload };
}
