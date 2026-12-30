// Masters → field lists for the shared add / edit / list screen (MasterCrudComponent).
// One entry per master; the route says which one (data: { master: 'vessels' }).

export type FieldType = 'text' | 'textarea' | 'number' | 'select' | 'date' | 'checkbox' | 'checkboxes' | 'datalist';

export interface MasterField {
  key: string;
  label: string;
  type: FieldType;
  options?: (string | { value: string; label: string })[];
  optionsFrom?: 'liners' | 'sacCodes';   // filled at run time (companies / Masters → Dropdown Options SAC_CODE)
  required?: boolean;
  upper?: boolean;                 // typed text is upper-cased
  col?: number;                    // bootstrap columns out of 12 (default 3)
  placeholder?: string;
  maxlength?: number;
  showIf?: (m: any) => boolean;    // e.g. GST % only when GST Applicable
  lockOnEdit?: boolean;            // shown but not editable on an existing record
}

export interface MasterColumn {
  key: string;
  label: string;
  fmt?: (row: any) => string;
}

export interface MasterConfig {
  title: string;                   // page title
  singular: string;                // "Vessel"
  endpoints: { list: string; create: string; update: string; delete?: string };
  listBody?: any;                  // extra body for the list call
  deleteByStatus?: boolean;        // no delete endpoint: update { id, status: 2 }
  nameKey: string;                 // shown in delete confirm
  columns: MasterColumn[];
  fields: MasterField[];
  defaults: any;
  searchKeys: string[];            // client-side filter
  filter?: { key: string; allLabel: string; options: { value: string; label: string }[] };  // select beside Search
}

export const DROPDOWN_TYPES = ['LEAD_SOURCE', 'CARGO_TYPE', 'SERVICE_TYPE', 'TEMPLATE', 'FOLLOW_TYPE', 'SALES_CONTACT',
  'SHIPMENT_TYPE', 'PACKAGE_TYPE', 'SHIPMENT_TERM', 'PACKAGE_DETAILS', 'SAC_CODE'];
const typeLabel = (t: string) => `${t || ''}`.split('_').map(w => w.charAt(0) + w.slice(1).toLowerCase()).join(' ');

const SHIPMENT_TYPES = [
  'EXP_SEA_FCL', 'EXP_SEA_LCL', 'EXP_AIR', 'EXP_OTHERS',
  'IMP_SEA_FCL', 'IMP_SEA_LCL', 'IMP_AIR', 'IMP_OTHERS', 'IMP_EXBOND', 'IMP_BREAKBULK',
  'CROSSCOUNTRY_EXP_FCL', 'CROSSCOUNTRY_EXP_LCL', 'CROSSCOUNTRY_EXP_AIR',
  'CROSSCOUNTRY_IMP_FCL', 'CROSSCOUNTRY_IMP_LCL', 'CROSSCOUNTRY_IMP_AIR',
].map(v => ({ value: v, label: v.split('_').join(' ') }));

const MODES = ['DIRECT EXPENSES', 'DIRECT INCOMES', 'INDIRECT EXPENSES', 'INDIRECT INCOMES',
  'CURRENT LIABILITIES', 'LOANS (LIABILITY)', 'CURRENT ASSETS', 'DUTIES & TAXES'];
const LEDGER_GROUPS = ['PURCHASE ACCOUNTS', 'SALES ACCOUNTS', 'DIRECT EXPENSES', 'INDIRECT EXPENSES',
  'CURRENT ASSETS', 'CURRENT LIABILITIES', 'DUTIES & TAXES'];
const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED'];
// fallback until Masters → Dropdown Options has SAC_CODE entries
const SAC_CODES = ['996511', '996521', '996711', '996712', '996713', '996719', '996791', '996799', '998519'];
const INCOTERMS = ['FOB', 'CIF', 'CFR', 'EXW', 'DAP', 'DDP'];
const INVOICE_TYPES = ['CREDIT INCOME', 'DOMESTIC CREDIT NOTE', 'DOMESTIC DEBIT NOTE', 'OVERSEAS BILL',
  'OVERSEAS CREDIT NOTE', 'TAX INVOICE', 'BILL OF SUPPLY', 'SEZ INVOICE'];

/** fields both charge-type masters share */
const chargeCommon = (): MasterField[] => [
  { key: 'mode', label: 'Mode', type: 'select', options: MODES, required: true },
  { key: 'chargeName', label: 'Charge Name', type: 'text', required: true, upper: true },
  { key: 'chargeDescription', label: 'Charge Description', type: 'text' },
  { key: 'chargeCode', label: 'Charge Code', type: 'text', upper: true },
  { key: 'accountingName', label: 'Accounting Name', type: 'text' },
  { key: 'ledgerGroup', label: 'Under (Ledger Group)', type: 'select', options: LEDGER_GROUPS },
  { key: 'openingBalanceType', label: 'Opening Balance Dr / Cr', type: 'select', options: ['Dr', 'Cr'] },
  { key: 'ledgerOpeningBalance', label: 'Ledger Opening Balance', type: 'number' },
  { key: 'ledgerBalanceDate', label: 'Ledger Balance Date', type: 'date' },
  { key: 'applicableTo', label: 'Applicable To', type: 'select', options: ['ALL', 'EXPORT', 'IMPORT'] },
  { key: 'defaultRate', label: 'Default Rate', type: 'number' },
  { key: 'currency', label: 'Currency', type: 'select', options: CURRENCIES },
  { key: 'sequenceNo', label: 'Sequence No', type: 'number' },
  { key: 'isActive', label: 'Is Active', type: 'select', options: ['ACTIVE', 'INACTIVE'], required: true },
  { key: 'gstApplicable', label: 'GST Applicable', type: 'checkbox' },
  { key: 'gstPercent', label: 'GST %', type: 'number', showIf: m => !!m.gstApplicable },
];

export const MASTER_CONFIGS: Record<string, MasterConfig> = {
  // ─────────────────────────── Ports (UN/LOCODE) ───────────────────────────
  //   Filled automatically when a port is searched in any Origin / Destination box (FreightUtils API);
  //   add your own CFS / ICD / place here. A port edited here is never overwritten by the API.
  ports: {
    title: 'Port Master', singular: 'Port',
    endpoints: { list: 'port/list', create: 'port/create', update: 'port/update', delete: 'port/delete' },
    listBody: { includeInactive: true },
    nameKey: 'label',
    columns: [
      { key: 'locode', label: 'UN/LOCODE' },
      { key: 'name', label: 'Port / Place' },
      { key: 'countryName', label: 'Country' },
      { key: 'functions', label: 'Type', fmt: r => `${r.functions || ''}`.split(',').filter(Boolean).join(', ') },
      { key: 'label', label: 'Shown As' },
      { key: 'source', label: 'Source', fmt: r => r.source === 'MANUAL' ? 'Added / edited here' : 'UN/LOCODE' },
      { key: 'status', label: 'Status', fmt: r => Number(r.status) === 1 ? 'ACTIVE' : 'INACTIVE' },
    ],
    fields: [
      { key: 'name', label: 'Port / Place Name', type: 'text', required: true, upper: true, col: 4 },
      { key: 'locode', label: 'UN/LOCODE', type: 'text', upper: true, maxlength: 5, placeholder: 'e.g. INMAA', col: 2 },
      { key: 'country', label: 'Country Code', type: 'text', upper: true, maxlength: 2, placeholder: 'IN', col: 2 },
      { key: 'countryName', label: 'Country', type: 'text', upper: true, placeholder: 'INDIA', col: 4 },
      { key: 'functions', label: 'Type', type: 'datalist', col: 4,
        options: ['port', 'airport', 'icd', 'rail', 'road', 'port,rail,road', 'icd,rail,road', 'border'] },
      { key: 'status', label: 'Status', type: 'select', col: 2, showIf: m => !!m.id,
        options: [{ value: '1', label: 'ACTIVE' }, { value: '0', label: 'INACTIVE' }] },
    ],
    defaults: { name: '', locode: '', country: '', countryName: '', functions: 'port', status: '1' },
    searchKeys: ['locode', 'name', 'countryName', 'label'],
  },

  // ─────────────────────────── Vessels ───────────────────────────
  vessels: {
    title: 'Vessel Master', singular: 'Vessel',
    endpoints: { list: 'vessel/getVessels', create: 'vessel/create', update: 'vessel/update', delete: 'vessel/delete' },
    nameKey: 'vesselName',
    columns: [
      { key: 'vesselCode', label: 'Vessel Code' },
      { key: 'vesselName', label: 'Vessel Name' },
      { key: 'vesselImo', label: 'IMO' },
      { key: 'liner', label: 'Liner' },
      { key: 'description', label: 'Description' },
    ],
    fields: [
      { key: 'vesselCode', label: 'Vessel Code', type: 'text', upper: true, maxlength: 20 },
      { key: 'vesselName', label: 'Vessel Name', type: 'text', required: true, upper: true },
      { key: 'vesselImo', label: 'Vessel IMO', type: 'text', maxlength: 7, placeholder: '7 digits' },
      { key: 'liner', label: 'Liner', type: 'datalist', optionsFrom: 'liners', upper: true },
      { key: 'description', label: 'Description', type: 'textarea', col: 12 },
    ],
    defaults: { vesselCode: '', vesselName: '', vesselImo: '', liner: '', description: '' },
    searchKeys: ['vesselCode', 'vesselName', 'vesselImo', 'liner'],
  },

  // ─────────────────────── Export charge types ───────────────────────
  'export-charge-types': {
    title: 'Export Charge Types', singular: 'Export Charge Type',
    endpoints: { list: 'expChargeType/getChargeTypes', create: 'expChargeType/create', update: 'expChargeType/update', delete: 'expChargeType/delete' },
    nameKey: 'chargeName',
    columns: [
      { key: 'chargeName', label: 'Charge Name' },
      { key: 'chargeCode', label: 'Code' },
      { key: 'mode', label: 'Mode' },
      { key: 'currency', label: 'Currency' },
      { key: 'defaultRate', label: 'Default Rate' },
      { key: 'gstPercent', label: 'GST %', fmt: r => r.gstApplicable ? `${r.gstPercent ?? 0}` : 'No' },
      { key: 'serviceAccountingCode', label: 'SAC' },
      { key: 'shipmentTypes', label: 'Shipment Types', fmt: r => (r.shipmentTypes || []).map((s: string) => s.split('_').join(' ')).join(', ') },
      { key: 'isActive', label: 'Active' },
    ],
    fields: [
      ...chargeCommon(),
      { key: 'shipmentTypes', label: 'Shipment Type', type: 'checkboxes', options: SHIPMENT_TYPES, required: true, col: 12 },
      { key: 'incotermsChargeGroup', label: 'Incoterms Chargegroup', type: 'select', options: INCOTERMS },
      { key: 'serviceTaxCategory', label: 'Service Tax Category', type: 'select', options: ['C&F', 'GTA', 'OTHER'] },
      { key: 'payableBy', label: 'Payable By', type: 'select', options: ['S', 'B'] },
      { key: 'serviceAccountingCode', label: 'Service Accounting Code', type: 'select', optionsFrom: 'sacCodes', options: SAC_CODES, required: true },
      { key: 'tdsApplicable', label: 'TDS Applicable', type: 'checkbox' },
      { key: 'purchaseBillType', label: 'Purchase Bill Type', type: 'select', options: ['PURCHASE BILL', 'DEBIT NOTE', 'CREDIT NOTE'] },
      { key: 'expenseTowards', label: 'Expense Towards', type: 'select', options: ['SHIPPER', 'CONSIGNEE', 'COMPANY'] },
      { key: 'sellingBillType', label: 'Selling Bill Type', type: 'select', options: INVOICE_TYPES },
      { key: 'buyrateCompanyType', label: 'Buyrate Company Type', type: 'select', options: ['SHIPPER', 'CONSIGNEE', 'AGENT', 'LINER'] },
    ],
    defaults: { mode: 'DIRECT INCOMES', isActive: 'ACTIVE', applicableTo: 'ALL', currency: 'INR', payableBy: 'S',
                gstApplicable: false, tdsApplicable: false, shipmentTypes: [] },
    searchKeys: ['chargeName', 'chargeCode', 'mode', 'serviceAccountingCode'],
  },

  // ───────────────────── Quotation charge types ─────────────────────
  'quotation-charge-types': {
    title: 'Quotation Charge Types', singular: 'Quotation Charge Type',
    endpoints: { list: 'chargeType/getChargeTypes', create: 'chargeType/create', update: 'chargeType/update' },
    deleteByStatus: true,
    nameKey: 'chargeName',
    columns: [
      { key: 'chargeName', label: 'Charge Name' },
      { key: 'chargeCode', label: 'Code' },
      { key: 'mode', label: 'Mode' },
      { key: 'currency', label: 'Currency' },
      { key: 'defaultRate', label: 'Default Rate' },
      { key: 'gstPercent', label: 'GST %', fmt: r => r.gstApplicable ? `${r.gstPercent ?? 0}` : 'No' },
      { key: 'shipmentType', label: 'Shipment Type', fmt: r => `${r.shipmentType || ''}`.split('_').join(' ') },
      { key: 'serviceAccountingCode', label: 'SAC' },
      { key: 'isActive', label: 'Active' },
    ],
    fields: [
      ...chargeCommon(),
      { key: 'shipmentType', label: 'Shipment Type', type: 'select', options: SHIPMENT_TYPES },
      { key: 'incotermsChargeGroup', label: 'Incoterms Chargegroup', type: 'select', options: INCOTERMS },
      { key: 'serviceTaxCategory', label: 'Service Tax Category', type: 'select', options: ['C&F', 'GTA', 'OTHER'] },
      { key: 'payableBy', label: 'Payable By', type: 'select', options: ['S', 'B'] },
      { key: 'serviceAccountingCode', label: 'Service Accounting Code', type: 'select', optionsFrom: 'sacCodes', options: SAC_CODES },
      { key: 'brokerage', label: 'Brokerage', type: 'number' },
    ],
    defaults: { mode: 'DIRECT INCOMES', isActive: 'ACTIVE', applicableTo: 'ALL', currency: 'INR', payableBy: 'S', gstApplicable: false },
    searchKeys: ['chargeName', 'chargeCode', 'mode', 'serviceAccountingCode'],
  },

  // ─────────── Dropdown options (lead source, cargo type, package type …) ───────────
  'dropdown-options': {
    title: 'Dropdown Options', singular: 'Dropdown Option',
    endpoints: { list: 'master/listOptions', create: 'master/addMaster', update: 'master/updateMaster', delete: 'master/deleteMaster' },
    listBody: { includeInactive: true },
    nameKey: 'name',
    columns: [
      { key: 'type', label: 'Dropdown', fmt: r => typeLabel(r.type) },
      { key: 'name', label: 'Option' },
      { key: 'status', label: 'Status', fmt: r => Number(r.status) === 1 ? 'ACTIVE' : 'INACTIVE' },
    ],
    fields: [
      { key: 'type', label: 'Dropdown', type: 'select', required: true, lockOnEdit: true, col: 4,
        options: DROPDOWN_TYPES.map(t => ({ value: t, label: typeLabel(t) })) },
      { key: 'name', label: 'Option Name', type: 'text', required: true, col: 5 },
      { key: 'status', label: 'Status', type: 'select', col: 3, showIf: m => !!m.id,
        options: [{ value: '1', label: 'ACTIVE' }, { value: '0', label: 'INACTIVE' }] },
    ],
    defaults: { type: '', name: '', status: '1' },
    searchKeys: ['type', 'name'],
    filter: { key: 'type', allLabel: 'All Dropdowns', options: DROPDOWN_TYPES.map(t => ({ value: t, label: typeLabel(t) })) },
  },
};
