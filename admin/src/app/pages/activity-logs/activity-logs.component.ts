import { CommonModule } from '@angular/common';
import { Component, OnInit, OnDestroy } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { ApiService } from '../../services/api/api.service';

@Component({
  selector: 'app-activity-logs',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './activity-logs.component.html',
  styleUrl: './activity-logs.component.scss'
})
export class ActivityLogsComponent implements OnInit, OnDestroy {

  private searchTimer: any = null;
  private delay = 400;

  logs: any[] = [];
  config: any = {};
  isLoading = true;

  modules: string[] = ['LEAD', 'LEAD_FOLLOWUP', 'LEAD_ATTACHMENT', 'MASTER', 'EMPLOYEE', 'AUTH'];
  actions: string[] = ['LOGIN', 'VIEW', 'OPEN', 'SEARCH', 'CREATE', 'UPDATE', 'DELETE', 'UPLOAD'];
  employees: any[] = [];

  constructor(private api: ApiService) {}

  ngOnInit(): void {
    this.config = {
      limit: 25, currentPage: 1, totalItems: 0,
      module: '', action: '', employeeId: '',
      dateFrom: '', dateTo: '', search: ''
    };
    this.loadEmployees();
    this.loadLogs(true);
  }

  ngOnDestroy(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
  }

  loadEmployees() {
    this.api.post('employee/list', { limit: 1000, offset: 0, status: 1 }).subscribe({
      next: (res: any) => {
        this.employees = (res?.data || []).map((e: any) => ({
          id: e.id,
          name: `${e.firstname || ''} ${e.lastname || ''}`.trim() || e.email
        }));
      },
      error: () => {}   // dropdown just stays empty for non-admins
    });
  }

  loadLogs(showLoader: boolean) {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      if (showLoader) this.isLoading = true;
      const limit = +this.config.limit || 25;
      const offset = (+this.config.currentPage - 1) * limit;

      const payload: any = { limit, offset };
      if (this.config.module)     payload.module     = this.config.module;
      if (this.config.action)     payload.action     = this.config.action;
      if (this.config.employeeId) payload.employeeId = this.config.employeeId;
      if (this.config.dateFrom)   payload.dateFrom   = this.config.dateFrom;
      if (this.config.dateTo)     payload.dateTo     = this.config.dateTo;
      if (this.config.search?.trim()) payload.search = this.config.search.trim();

      this.api.post('log/getLogs', payload).subscribe({
        next: (res: any) => {
          this.logs = res?.data || [];
          this.config.totalItems = res?.count ?? 0;
          this.isLoading = false;
        },
        error: (err: any) => { this.isLoading = false; this.api.exceptionHandling(err); }
      });
    }, this.delay);
  }

  clearFilters() {
    this.config = {
      ...this.config,
      module: '', action: '', employeeId: '',
      dateFrom: '', dateTo: '', search: '',
      currentPage: 1
    };
    this.loadLogs(true);
  }

  getTotalPages(): number {
    return Math.ceil((+this.config.totalItems || 0) / (+this.config.limit || 25));
  }

  /** 1 2 3 … 46 47   — first, last, and the pages around the current one; gaps become '…' */
  getPages(): (number | string)[] {
    const total = this.getTotalPages();
    const cur = +this.config.currentPage || 1;
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    const keep = new Set<number>([1, 2, total - 1, total, cur - 1, cur, cur + 1]);
    if (cur <= 4) [3, 4, 5].forEach(p => keep.add(p));                       // near the start: 1 2 3 4 5 … 46 47
    if (cur >= total - 3) [total - 4, total - 3, total - 2].forEach(p => keep.add(p));  // near the end
    const pages = [...keep].filter(p => p >= 1 && p <= total).sort((a, b) => a - b);
    const out: (number | string)[] = [];
    pages.forEach((p, i) => {
      if (i && p - pages[i - 1] > 1) out.push(p - pages[i - 1] === 2 ? p - 1 : '…');
      out.push(p);
    });
    return out;
  }

  get firstEntry() { return this.config.totalItems ? (this.config.currentPage - 1) * this.config.limit + 1 : 0; }
  get lastEntry() { return (this.config.currentPage - 1) * this.config.limit + this.logs.length; }

  pageChanged(page: number | string) {
    if (typeof page !== 'number') return;   // the '…' gap
    if (page < 1 || page > this.getTotalPages()) return;
    this.config.currentPage = page;
    this.loadLogs(true);
  }

}