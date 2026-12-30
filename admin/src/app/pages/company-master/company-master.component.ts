import { CommonModule } from '@angular/common';
import { Component, OnInit, OnDestroy, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api/api.service';
import { CompanyFormComponent, COMPANY_TYPES } from '../../components/company-form/company-form.component';

declare var $: any;

@Component({
  selector: 'app-company-master',
  standalone: true,
  imports: [CommonModule, FormsModule, CompanyFormComponent],
  templateUrl: './company-master.component.html',
  styleUrl: './company-master.component.scss'
})
export class CompanyMasterComponent implements OnInit, OnDestroy {
  @ViewChild(CompanyFormComponent) form!: CompanyFormComponent;

  types = COMPANY_TYPES;
  companies: any[] = [];
  isLoading = true;
  config: any = { search: '', type: '', includeInactive: true, limit: 25, currentPage: 1, totalItems: 0 };
  deleteTarget: any = null;
  private timer: any = null;

  constructor(private api: ApiService) {}

  ngOnInit(): void { this.load(true); }
  ngOnDestroy(): void { if (this.timer) clearTimeout(this.timer); }

  typeLabel(k: string) { return this.types.find(t => t.key === k)?.label || k; }
  defaultBranch(c: any) { return (c.branches || []).find((b: any) => b.isDefault) || (c.branches || [])[0] || {}; }
  cities(c: any) { return (c.branches || []).map((b: any) => b.city).join(', '); }

  load(showLoader = false) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      if (showLoader) this.isLoading = true;
      const limit = +this.config.limit || 10;
      this.api.post('company/getCompanies', {
        search: this.config.search, type: this.config.type, includeInactive: this.config.includeInactive,
        limit, offset: (this.config.currentPage - 1) * limit,
      }).subscribe({
        next: (res: any) => { this.companies = res?.data || []; this.config.totalItems = res?.count || 0; this.isLoading = false; },
        error: (err: any) => { this.isLoading = false; this.api.exceptionHandling(err); }
      });
    }, showLoader ? 0 : 350);
  }

  search() { this.config.currentPage = 1; this.load(false); }
  clear() { this.config = { ...this.config, search: '', type: '', currentPage: 1 }; this.load(false); }

  add() { this.form.openNew(this.config.type || undefined); }
  edit(c: any) { this.form.open(c); }
  onSaved() { this.load(false); }

  askDelete(c: any) { this.deleteTarget = c; $('#coDeleteModal').modal('show'); }
  cancelDelete() { this.deleteTarget = null; $('#coDeleteModal').modal('hide'); }
  confirmDelete() {
    const c = this.deleteTarget;
    if (!c) return;
    this.api.post('company/delete', { id: c.id }).subscribe({
      next: (res: any) => {
        if (res?.status === 1) this.api.successMessage(res.message || 'Deleted');
        else this.api.solidErrorMessage(res?.message || 'Could not delete');
        this.cancelDelete(); this.load(false);
      },
      error: (err: any) => { this.api.solidErrorMessage(err?.error?.message || 'Could not delete'); this.cancelDelete(); }
    });
  }

  // paging
  get totalPages() { return Math.max(1, Math.ceil((+this.config.totalItems || 0) / (+this.config.limit || 10))); }
  go(p: number) { if (p < 1 || p > this.totalPages) return; this.config.currentPage = p; this.load(false); }
  get pages(): number[] {
    const t = this.totalPages, c = this.config.currentPage, s = Math.max(1, c - 2), e = Math.min(t, s + 4);
    return Array.from({ length: e - s + 1 }, (_, i) => s + i);
  }
}
