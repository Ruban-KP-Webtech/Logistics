// Masters → Custom Report (admins only)
//   Pick a data source, tick + order the columns, add filters and a date range, run.
//   On screen: sort by any column, group by one column (count + sums), totals row, Excel.
//   Save the set-up as a named report and open it again later (backend: report.controller.js).

import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import * as XLSX from 'xlsx';
import { ApiService } from '../../../services/api/api.service';

declare var $: any;

type ColType = 'text' | 'number' | 'date';
interface Col { key: string; label: string; type: ColType; count?: number; }
interface Filter { field: string; op: string; value: string; value2: string; }
interface Saved { id: number; name: string; source: string; config: any; }

const OPS: { [t in ColType]: { op: string; label: string }[] } = {
  text: [
    { op: 'contains', label: 'contains' }, { op: 'equals', label: 'is' }, { op: 'notEquals', label: 'is not' },
    { op: 'startsWith', label: 'starts with' }, { op: 'in', label: 'is one of (a, b, c)' },
    { op: 'empty', label: 'is empty' }, { op: 'notEmpty', label: 'is not empty' },
  ],
  number: [
    { op: 'equals', label: '=' }, { op: 'notEquals', label: '≠' }, { op: 'gt', label: '>' }, { op: 'gte', label: '≥' },
    { op: 'lt', label: '<' }, { op: 'lte', label: '≤' }, { op: 'between', label: 'between' },
    { op: 'empty', label: 'is empty' }, { op: 'notEmpty', label: 'is not empty' },
  ],
  date: [
    { op: 'equals', label: 'on' }, { op: 'gte', label: 'on or after' }, { op: 'lte', label: 'on or before' },
    { op: 'between', label: 'between' }, { op: 'empty', label: 'is empty' }, { op: 'notEmpty', label: 'is not empty' },
  ],
};

@Component({
  selector: 'app-custom-report',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './custom-report.component.html',
  styleUrl: './custom-report.component.scss'
})
export class CustomReportComponent implements OnInit {
  // set-up
  sources: { key: string; label: string; dateFields: string[] }[] = [];
  source = '';
  allCols: Col[] = [];
  picked: string[] = [];          // chosen columns, in order
  colSearch = '';
  filters: Filter[] = [];
  dateField = '';
  dateFrom = '';
  dateTo = '';
  groupBy = '';
  sumKeys: string[] = [];         // number columns summed when grouped / in the totals row
  employee = '';                  // employee-wise: only rows where this employee is the sales contact / customer care / creator
  employees: { id: number; name: string }[] = [];
  panel: 'columns' | 'filters' | 'group' = 'columns';
  showSetup = true;

  // saved reports
  saved: Saved[] = [];
  savedId: number | null = null;
  saveName = '';
  saveAsNew = false;

  // results
  loadingCols = false;
  running = false;
  ran = false;
  resultCols: Col[] = [];
  rows: any[] = [];
  total = 0;
  truncated = false;
  sortKey = '';
  sortDir: 'asc' | 'desc' = 'asc';
  showDetail = false;             // grouped: show the rows under each group too
  page = 1;
  pageSize = 50;

  constructor(private api: ApiService) {}

  ngOnInit(): void {
    this.api.post('report/sources', {}).subscribe({
      next: (r: any) => { this.sources = r?.data || []; },
      error: (e: any) => this.api.exceptionHandling(e),
    });
    this.api.post('report/employees', {}).subscribe({ next: (r: any) => this.employees = r?.data || [], error: () => {} });
    this.loadSaved();
  }

  /** one click: group the report by employee (adds the Employee column if needed) */
  groupByEmployee() {
    if (!this.colOf('employee')) return;
    if (!this.picked.includes('employee')) this.picked.unshift('employee');
    this.groupBy = 'employee';
    if (this.ran) this.run();
  }

  // ── source & columns ──
  get sourceInfo() { return this.sources.find(s => s.key === this.source); }
  colOf(key: string): Col | undefined { return this.allCols.find(c => c.key === key); }
  labelOf(key: string) { return this.colOf(key)?.label || key; }
  typeOf(key: string): ColType { return this.colOf(key)?.type || 'text'; }

  onSource(keepConfig?: any) {
    this.allCols = []; this.ran = false; this.rows = [];
    if (!this.source) return;
    this.loadingCols = true;
    this.api.post('report/columns', { source: this.source }).subscribe({
      next: (r: any) => {
        this.loadingCols = false;
        this.allCols = r?.data || [];
        if (keepConfig) { this.applyConfig(keepConfig); return; }
        // fresh source: first 8 columns, the source's main date field
        this.picked = this.allCols.slice(0, 8).map(c => c.key);
        this.filters = []; this.groupBy = ''; this.sortKey = '';
        this.dateField = (this.sourceInfo?.dateFields || []).find(f => this.colOf(f)) || '';
        this.sumKeys = this.picked.filter(k => this.typeOf(k) === 'number');
      },
      error: (e: any) => { this.loadingCols = false; this.api.exceptionHandling(e); },
    });
  }

  get shownCols(): Col[] {
    const q = this.colSearch.trim().toUpperCase();
    return q ? this.allCols.filter(c => c.label.toUpperCase().includes(q) || c.key.toUpperCase().includes(q)) : this.allCols;
  }
  isPicked(k: string) { return this.picked.includes(k); }
  togglePick(k: string) {
    const i = this.picked.indexOf(k);
    if (i >= 0) { this.picked.splice(i, 1); this.sumKeys = this.sumKeys.filter(x => x !== k); }
    else { this.picked.push(k); if (this.typeOf(k) === 'number') this.sumKeys.push(k); }
  }
  pickAll(on: boolean) {
    const keys = this.shownCols.map(c => c.key);
    if (on) keys.forEach(k => { if (!this.isPicked(k)) this.togglePick(k); });
    else this.picked.filter(k => keys.includes(k)).forEach(k => this.togglePick(k));
  }
  move(i: number, d: number) {
    const j = i + d;
    if (j < 0 || j >= this.picked.length) return;
    [this.picked[i], this.picked[j]] = [this.picked[j], this.picked[i]];
  }
  get activeFilterCount() { return this.filters.filter(f => !this.needsValue(f) || `${f.value ?? ''}`.trim() !== '').length; }
  /** short summary of the set-up, shown when the set-up panel is folded */
  get summary(): string {
    const parts = [`${this.picked.length} columns`];
    if (this.employee) parts.push(`employee ${this.employee}`);
    if (this.dateField && (this.dateFrom || this.dateTo)) parts.push(`${this.labelOf(this.dateField)} ${this.dateFrom || '…'} → ${this.dateTo || '…'}`);
    if (this.activeFilterCount) parts.push(`${this.activeFilterCount} filter${this.activeFilterCount > 1 ? 's' : ''}`);
    if (this.groupBy) parts.push(`grouped by ${this.labelOf(this.groupBy)}`);
    return parts.join(' · ');
  }
  get dateCols(): Col[] { return this.allCols.filter(c => c.type === 'date'); }
  get numberPicked(): string[] { return this.picked.filter(k => this.typeOf(k) === 'number'); }
  toggleSum(k: string) { const i = this.sumKeys.indexOf(k); i >= 0 ? this.sumKeys.splice(i, 1) : this.sumKeys.push(k); }

  // ── filters ──
  opsFor(f: Filter) { return OPS[this.typeOf(f.field)] || OPS.text; }
  addFilter() { this.filters.push({ field: this.picked[0] || this.allCols[0]?.key || '', op: 'contains', value: '', value2: '' }); this.fixOp(this.filters[this.filters.length - 1]); }
  removeFilter(i: number) { this.filters.splice(i, 1); }
  fixOp(f: Filter) { if (!this.opsFor(f).some(o => o.op === f.op)) f.op = this.opsFor(f)[0].op; }
  needsValue(f: Filter) { return !['empty', 'notEmpty'].includes(f.op); }
  inputType(f: Filter) { const t = this.typeOf(f.field); return t === 'date' ? 'date' : t === 'number' ? 'number' : 'text'; }

  // date presets
  preset(p: 'month' | 'lastMonth' | 'fy' | 'lastFy' | 'clear') {
    const d = new Date(), y = d.getFullYear(), m = d.getMonth();
    const iso = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
    const fyStart = m >= 3 ? y : y - 1;
    if (p === 'month')     { this.dateFrom = iso(new Date(y, m, 1));          this.dateTo = iso(new Date(y, m + 1, 0)); }
    if (p === 'lastMonth') { this.dateFrom = iso(new Date(y, m - 1, 1));      this.dateTo = iso(new Date(y, m, 0)); }
    if (p === 'fy')        { this.dateFrom = iso(new Date(fyStart, 3, 1));    this.dateTo = iso(new Date(fyStart + 1, 2, 31)); }
    if (p === 'lastFy')    { this.dateFrom = iso(new Date(fyStart - 1, 3, 1)); this.dateTo = iso(new Date(fyStart, 2, 31)); }
    if (p === 'clear')     { this.dateFrom = ''; this.dateTo = ''; }
  }

  // ── run ──
  run(refresh = false) {
    if (!this.source) { this.api.solidErrorMessage('Pick a data source'); return; }
    if (!this.picked.length) { this.api.solidErrorMessage('Tick at least one column'); return; }
    if (this.dateFrom && this.dateTo && this.dateTo < this.dateFrom) { this.api.solidErrorMessage('Date To is before Date From'); return; }
    this.running = true;
    this.api.post('report/run', {
      source: this.source, columns: this.picked, filters: this.filters, employee: this.employee,
      dateField: this.dateField, dateFrom: this.dateFrom, dateTo: this.dateTo, refresh,
    }).subscribe({
      next: (r: any) => {
        this.running = false;
        if (r?.status !== 1) { this.api.solidErrorMessage(r?.message || 'Could not run the report'); return; }
        this.resultCols = r.data.columns || [];
        this.rows = r.data.rows || [];
        this.total = r.data.total || 0;
        this.truncated = !!r.data.truncated;
        this.ran = true; this.page = 1; this.showSetup = false;
        if (this.sortKey && !this.resultCols.some(c => c.key === this.sortKey)) this.sortKey = '';
        if (this.groupBy && !this.picked.includes(this.groupBy)) this.groupBy = '';
      },
      error: (e: any) => { this.running = false; this.api.exceptionHandling(e); },
    });
  }

  // ── view: sort / group / totals ──
  sortBy(k: string) {
    if (this.sortKey === k) this.sortDir = this.sortDir === 'asc' ? 'desc' : 'asc';
    else { this.sortKey = k; this.sortDir = 'asc'; }
  }
  private cmp(a: any, b: any, t: ColType) {
    if (t === 'number') return (parseFloat(a) || 0) - (parseFloat(b) || 0);
    return `${a ?? ''}`.localeCompare(`${b ?? ''}`, undefined, { numeric: true });
  }
  get sortedRows(): any[] {
    if (!this.sortKey) return this.rows;
    const t = this.typeOf(this.sortKey), dir = this.sortDir === 'asc' ? 1 : -1;
    return [...this.rows].sort((a, b) => this.cmp(a[this.sortKey], b[this.sortKey], t) * dir);
  }
  get pagedRows(): any[] { return this.sortedRows.slice((this.page - 1) * this.pageSize, this.page * this.pageSize); }
  get totalPages() { return Math.max(1, Math.ceil(this.rows.length / this.pageSize)); }
  go(p: number) { if (p >= 1 && p <= this.totalPages) this.page = p; }

  private sumOf(list: any[], k: string) { return Math.round(list.reduce((t, r) => t + (parseFloat(r[k]) || 0), 0) * 100) / 100; }
  get sumCols(): Col[] { return this.resultCols.filter(c => c.type === 'number' && this.sumKeys.includes(c.key)); }
  totalOf(k: string) { return this.sumOf(this.rows, k); }
  isSum(k: string) { return this.sumKeys.includes(k) && this.typeOf(k) === 'number'; }

  /** grouped view: one line per value of groupBy, with count and sums */
  get groups(): { value: string; count: number; sums: { [k: string]: number }; rows: any[] }[] {
    if (!this.groupBy) return [];
    const m = new Map<string, any[]>();
    this.sortedRows.forEach(r => { const v = `${r[this.groupBy] ?? ''}` || '(blank)'; if (!m.has(v)) m.set(v, []); m.get(v)!.push(r); });
    const out = [...m.entries()].map(([value, rows]) => ({
      value, count: rows.length, rows,
      sums: Object.fromEntries(this.sumCols.map(c => [c.key, this.sumOf(rows, c.key)])),
    }));
    // biggest first by the first summed column, else by count
    const k = this.sumCols[0]?.key;
    return out.sort((a, b) => (k ? b.sums[k] - a.sums[k] : b.count - a.count) || a.value.localeCompare(b.value));
  }

  cellText(r: any, c: Col) {
    const v = r[c.key];
    if (v === '' || v === null || v === undefined) return '';
    if (c.type === 'number') { const n = parseFloat(v); return isNaN(n) ? v : n.toLocaleString('en-IN', { maximumFractionDigits: 2 }); }
    if (c.type === 'date') { const s = `${v}`; return /^\d{4}-\d{2}-\d{2}/.test(s) ? `${s.slice(8, 10)}-${s.slice(5, 7)}-${s.slice(0, 4)}${s.length > 10 ? ' ' + s.slice(11, 16) : ''}` : s; }
    return v;
  }
  money(n: number) { return (n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 }); }

  // ── Excel ──
  exportExcel() {
    if (!this.rows.length) { this.api.solidErrorMessage('Run the report first'); return; }
    const wb = XLSX.utils.book_new();
    const detail = this.sortedRows.map(r => Object.fromEntries(this.resultCols.map(c => [c.label, c.type === 'number' && r[c.key] !== '' ? +r[c.key] : r[c.key]])));
    if (this.sumCols.length) detail.push(Object.fromEntries(this.resultCols.map((c, i) => [c.label, i === 0 ? 'TOTAL' : (this.isSum(c.key) ? this.totalOf(c.key) : '')])));
    if (this.groupBy) {
      const g = this.groups.map(x => ({ [this.labelOf(this.groupBy)]: x.value, Count: x.count, ...Object.fromEntries(this.sumCols.map(c => [c.label, x.sums[c.key]])) }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(g), 'Summary');
    }
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(detail), 'Rows');
    const name = (this.savedName || this.sourceInfo?.label || 'report').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    XLSX.writeFile(wb, `${name}-${new Date().toISOString().slice(0, 10)}.xlsx`);
  }

  // ── saved reports ──
  get savedName() { return this.saved.find(s => s.id === this.savedId)?.name || ''; }
  loadSaved(selectId?: number) {
    this.api.post('report/list', {}).subscribe({
      next: (r: any) => { this.saved = r?.data || []; if (selectId) this.savedId = selectId; },
      error: () => {},
    });
  }
  private config() {
    return { columns: this.picked, filters: this.filters, employee: this.employee, dateField: this.dateField, dateFrom: this.dateFrom, dateTo: this.dateTo,
             groupBy: this.groupBy, sumKeys: this.sumKeys, sortKey: this.sortKey, sortDir: this.sortDir };
  }
  private applyConfig(c: any) {
    const has = (k: string) => !!this.colOf(k);
    this.picked = (c.columns || []).filter(has);
    this.filters = (c.filters || []).filter((f: Filter) => has(f.field)).map((f: any) => ({ ...f, value: f.value ?? '', value2: f.value2 ?? '' }));
    this.dateField = has(c.dateField) ? c.dateField : '';
    this.dateFrom = c.dateFrom || ''; this.dateTo = c.dateTo || '';
    this.employee = c.employee || '';
    this.groupBy = has(c.groupBy) ? c.groupBy : '';
    this.sumKeys = (c.sumKeys || []).filter(has);
    this.sortKey = has(c.sortKey) ? c.sortKey : ''; this.sortDir = c.sortDir === 'desc' ? 'desc' : 'asc';
    this.run();
  }
  openSaved() {
    const s = this.saved.find(x => x.id === this.savedId);
    if (!s) { this.newReport(); return; }
    this.source = s.source;
    this.onSource(s.config || {});
  }
  newReport() {
    this.savedId = null; this.source = ''; this.allCols = []; this.picked = []; this.filters = [];
    this.dateField = ''; this.dateFrom = ''; this.dateTo = ''; this.groupBy = ''; this.sumKeys = []; this.sortKey = ''; this.employee = '';
    this.ran = false; this.rows = [];
  }
  openSave(asNew: boolean) {
    if (!this.source || !this.picked.length) { this.api.solidErrorMessage('Pick a source and columns first'); return; }
    this.saveAsNew = asNew || !this.savedId;
    this.saveName = this.saveAsNew ? (this.savedName ? `${this.savedName} (copy)` : '') : this.savedName;
    $('#reportSaveModal').modal('show');
  }
  closeSave() { $('#reportSaveModal').modal('hide'); }
  save() {
    const name = this.saveName.trim();
    if (!name) { this.api.solidErrorMessage('Give the report a name'); return; }
    this.api.post('report/save', { id: this.saveAsNew ? null : this.savedId, name, source: this.source, config: this.config() }).subscribe({
      next: (r: any) => {
        if (r?.status !== 1) { this.api.solidErrorMessage(r?.message || 'Could not save'); return; }
        this.api.successMessage(r.message); this.closeSave(); this.loadSaved(r.data.id);
      },
      error: (e: any) => this.api.solidErrorMessage(e?.error?.message || 'Could not save'),
    });
  }
  askDelete() { if (this.savedId) $('#reportDeleteModal').modal('show'); }
  closeDelete() { $('#reportDeleteModal').modal('hide'); }
  confirmDelete() {
    this.api.post('report/delete', { id: this.savedId }).subscribe({
      next: (r: any) => {
        if (r?.status !== 1) { this.api.solidErrorMessage(r?.message || 'Could not delete'); return; }
        this.api.successMessage(r.message); this.closeDelete(); this.newReport(); this.loadSaved();
      },
      error: (e: any) => this.api.solidErrorMessage(e?.error?.message || 'Could not delete'),
    });
  }
}
