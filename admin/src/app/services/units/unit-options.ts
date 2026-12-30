// One list of charge units for every Unit dropdown (booking Rate tab, quotation version items, contracts …).
// A value saved earlier that is not in this list is still shown in the dropdown (see hasUnit).
export const UNIT_OPTIONS: string[] = [
  'CONTAINER', 'CBM', 'CUBIC METER', 'KGS', 'Shipment', 'BL',
  'Pieces', "No's", 'Pallet', 'Carton', 'Bale', 'Drum',
  'Gross', 'Gross yards', 'Tablets', 'Tubes', 'US Gallons',
];

/** true when `v` is one of UNIT_OPTIONS (case-insensitive) — otherwise show it as an extra option */
export const hasUnit = (v: any): boolean => !v || UNIT_OPTIONS.some(u => u.toUpperCase() === `${v}`.trim().toUpperCase());
