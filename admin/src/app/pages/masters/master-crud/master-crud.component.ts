// Masters → shared list / add / edit / delete screen.
// Which master it shows comes from the route: { path: 'vessel-master', data: { master: 'vessels' } }.
// Field lists live in master-configs.ts.

import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import * as XLSX from 'xlsx';
import { ApiService } from '../../../services/api/api.service';
import { MASTER_CONFIGS, MasterConfig, MasterField } from './master-configs';

declare var $: any;

@Component({
  selector: 'app-master-crud',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './master-crud.component.html',
  styleUrl: './master-crud.component.scss'
})
export class MasterCrudComponent implements OnInit {
  cfg!: MasterConfig;
  rows: any[] = [];
  isLoading = true;
  isSaving = false;
  search = '';
  filterValue = '';        // value of the select beside Search ('' = all)
  pageSize = 25;
  page = 1;

  edit: any = {};          // the record in the popup
  deleting: any = null;
  liners: string[] = [];
  sacCodes: string[] = [];          // Masters → Dropdown Options → SAC Code

  constructor(private api: ApiService, private route: ActivatedRoute) {}

  ngOnInit(): void {
    const key = this.route.snapshot.data['master'];
    this.cfg = MASTER_CONFIGS[key];
    if (!this.cfg) return;
    if (this.cfg.filter) this.filterValue = '';
    if (this.cfg.fields.some(f => f.optionsFrom === 'sacCodes')) {
      this.api.post('master/getMasters', {}).subscribe({
        next: (r: any) => this.sacCodes = r?.data?.sacCodes || [], error: () => {},
      });
    }
    if (this.cfg.fields.some(f => f.optionsFrom === 'liners')) {
      this.api.post('company/getCompanies', {}).subscribe({   // all companies: any company can be a liner
        next: (r: any) => this.liners = (r?.data || []).map((c: any) => c.companyName), error: () => {},
      });
    }
    this.load();
  }

  load() {
    this.isLoading = true;
    this.api.post(this.cfg.endpoints.list, { ...(this.cfg.listBody || {}) }).subscribe({
      next: (r: any) => { this.rows = r?.data || []; this.isLoading = false; },
      error: (e: any) => { this.isLoading = false; this.api.exceptionHandling(e); },
    });
  }

  // ── list ──
  get filtered(): any[] {
    const q = this.search.trim().toUpperCase();
    const fk = this.cfg.filter?.key;
    const base = fk && this.filterValue ? this.rows.filter(r => `${r[fk] ?? ''}` === this.filterValue) : this.rows;
    if (!q) return base;
    return base.filter(r =>
      this.cfg.searchKeys.some(k => `${r[k] ?? ''}`.toUpperCase().includes(q)) ||
      this.cfg.columns.some(c => c.fmt && `${c.fmt(r)}`.toUpperCase().includes(q)));
  }
  get totalPages() { return Math.max(1, Math.ceil(this.filtered.length / this.pageSize)); }
  get shown(): any[] {
    if (this.page > this.totalPages) this.page = this.totalPages;
    return this.filtered.slice((this.page - 1) * this.pageSize, this.page * this.pageSize);
  }
  go(p: number) { if (p >= 1 && p <= this.totalPages) this.page = p; }
  cell(row: any, c: { key: string; fmt?: (r: any) => string }) { return c.fmt ? c.fmt(row) : (row[c.key] ?? ''); }

  exportExcel() {
    if (!this.filtered.length) { this.api.solidErrorMessage('Nothing to export'); return; }
    const data = this.filtered.map(r => Object.fromEntries(this.cfg.columns.map(c => [c.label, this.cell(r, c)])));
    const ws = XLSX.utils.json_to_sheet(data), wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, this.cfg.singular.slice(0, 30));
    XLSX.writeFile(wb, `${this.cfg.title.toLowerCase().replace(/\s+/g, '-')}-${new Date().toISOString().slice(0, 10)}.xlsx`);
  }

  // ── popup ──
  openNew() {
    this.edit = JSON.parse(JSON.stringify(this.cfg.defaults));
    if (this.cfg.filter && this.filterValue) this.edit[this.cfg.filter.key] = this.filterValue;   // Add starts on the filtered dropdown
    $('#masterModal').modal('show');
  }
  openEdit(row: any) {
    const e = { ...JSON.parse(JSON.stringify(this.cfg.defaults)), ...JSON.parse(JSON.stringify(row)) };
    this.cfg.fields.forEach(f => {
      if (f.type === 'checkbox') e[f.key] = !!e[f.key];
      if (f.type === 'checkboxes' && !Array.isArray(e[f.key])) {
        try { e[f.key] = JSON.parse(e[f.key] || '[]'); } catch { e[f.key] = []; }
      }
      if (e[f.key] === null || e[f.key] === undefined) e[f.key] = f.type === 'checkboxes' ? [] : (f.type === 'checkbox' ? false : '');
      if (f.type === 'select' && typeof e[f.key] === 'number') e[f.key] = `${e[f.key]}`;   // <select> values are strings
    });
    this.edit = e;
    $('#masterModal').modal('show');
  }
  close() { $('#masterModal').modal('hide'); }

  shown_(f: MasterField) { return !f.showIf || f.showIf(this.edit); }
  opts(f: MasterField): { value: string; label: string }[] {
    const list = f.optionsFrom === 'liners' ? this.liners
      : f.optionsFrom === 'sacCodes' ? (this.sacCodes.length ? this.sacCodes : (f.options || []))
      : (f.options || []);
    return list.map((o: any) => typeof o === 'string' ? { value: o, label: o } : o);
  }
  hasOpt(f: MasterField, v: any) { return this.opts(f).some(o => o.value === v); }
  locked(f: MasterField) { return !!f.lockOnEdit && !!this.edit.id; }
  upper(f: MasterField) { if (f.upper && typeof this.edit[f.key] === 'string') this.edit[f.key] = this.edit[f.key].toUpperCase(); }

  isChecked(f: MasterField, v: string) { return (this.edit[f.key] || []).includes(v); }
  toggleCheck(f: MasterField, v: string) {
    const l: string[] = [...(this.edit[f.key] || [])], i = l.indexOf(v);
    i >= 0 ? l.splice(i, 1) : l.push(v);
    this.edit[f.key] = l;
  }
  get allChecked() {
    const f = this.cfg.fields.find(x => x.type === 'checkboxes');
    return !!f && this.opts(f).every(o => this.isChecked(f, o.value));
  }
  toggleAll(f: MasterField, on: boolean) { this.edit[f.key] = on ? this.opts(f).map(o => o.value) : []; }

  save() {
    for (const f of this.cfg.fields) {
      if (!f.required || !this.shown_(f)) continue;
      const v = this.edit[f.key];
      if (f.type === 'checkboxes' ? !(v || []).length : !`${v ?? ''}`.trim()) {
        this.api.solidErrorMessage(`${f.label} is required`); return;
      }
    }
    if (this.isSaving) return;
    this.isSaving = true;
    const isNew = !this.edit.id;
    const body: any = { ...this.edit };
    this.cfg.fields.forEach(f => { if (f.showIf && !f.showIf(this.edit)) body[f.key] = null; });
    this.api.post(isNew ? this.cfg.endpoints.create : this.cfg.endpoints.update, body).subscribe({
      next: (r: any) => {
        this.isSaving = false;
        if (r?.status !== 1) { this.api.solidErrorMessage(r?.message || 'Could not save'); return; }
        this.api.successMessage(r.message || (isNew ? 'Added' : 'Updated'));
        this.close(); this.load();
      },
      error: (e: any) => { this.isSaving = false; this.api.solidErrorMessage(e?.error?.message || 'Could not save'); },
    });
  }

  // ── delete ──
  askDelete(row: any) { this.deleting = row; $('#masterDeleteModal').modal('show'); }
  closeDelete() { $('#masterDeleteModal').modal('hide'); this.deleting = null; }
  confirmDelete() {
    if (!this.deleting) return;
    const call = this.cfg.endpoints.delete
      ? this.api.post(this.cfg.endpoints.delete, { id: this.deleting.id })
      : this.api.post(this.cfg.endpoints.update, { id: this.deleting.id, status: 2 });
    call.subscribe({
      next: (r: any) => {
        if (r?.status !== 1) { this.api.solidErrorMessage(r?.message || 'Could not delete'); return; }
        this.api.successMessage(r.message || 'Deleted');
        this.closeDelete(); this.load();
      },
      error: (e: any) => this.api.solidErrorMessage(e?.error?.message || 'Could not delete'),
    });
  }
}
