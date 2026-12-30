import { CommonModule } from '@angular/common';
import { Component, OnInit, OnDestroy } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { ApiService } from '../../services/api/api.service';

declare var $: any;

@Component({
  selector: 'app-recycle-bin',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './recycle-bin.component.html',
  styleUrl: './recycle-bin.component.scss'
})
export class RecycleBinComponent implements OnInit, OnDestroy {

  private searchTimer: any = null;
  private delay = 400;

  items: any[] = [];
  config: any = {};
  isLoading = true;

  modules = [
    { key: '',          label: 'All Modules' },
    { key: 'LEAD',      label: 'Leads' },
    { key: 'ENQUIRY',   label: 'Enquiries' },
    { key: 'QUOTATION', label: 'Quotations' },
    { key: 'EXP_BOOKING', label: 'Export Bookings' },
    { key: 'COMPANY',     label: 'Companies' },
  ];

  // action target for the confirm modals
  target: any = null;
  emptyModule = '';   // '' = all

  constructor(private api: ApiService) {}

  ngOnInit(): void {
    this.config = { limit: 25, currentPage: 1, totalItems: 0, module: '', search: '' };
    this.loadBin(true);
  }

  ngOnDestroy(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
  }

  loadBin(showLoader: boolean) {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      if (showLoader) this.isLoading = true;
      const limit = +this.config.limit || 25;
      const offset = (+this.config.currentPage - 1) * limit;

      const payload: any = { limit, offset };
      if (this.config.module) payload.module = this.config.module;
      if (this.config.search?.trim()) payload.search = this.config.search.trim();

      this.api.post('recycle/getBin', payload).subscribe({
        next: (res: any) => {
          this.items = res?.data || [];
          this.config.totalItems = res?.count ?? 0;
          this.isLoading = false;
        },
        error: (err: any) => { this.isLoading = false; this.api.exceptionHandling(err); }
      });
    }, this.delay);
  }

  clearFilters() {
    this.config = { ...this.config, module: '', search: '', currentPage: 1 };
    this.loadBin(true);
  }

  // ── Restore ──
  restore(item: any) {
    this.api.post('recycle/restore', { module: item.module, id: item.id }).subscribe({
      next: () => { this.api.successMessage('Restored!'); this.loadBin(false); },
      error: (err: any) => this.api.exceptionHandling(err)
    });
  }

  // ── Purge single (confirm modal) ──
  openPurge(item: any) { this.target = item; $('#purgeModal').modal('show'); }
  cancelPurge() { $('#purgeModal').modal('hide'); this.target = null; }
  confirmPurge() {
    if (!this.target) return;
    this.api.post('recycle/purge', { module: this.target.module, id: this.target.id }).subscribe({
      next: () => {
        $('#purgeModal').modal('hide');
        this.api.successMessage('Permanently deleted!');
        this.target = null;
        this.loadBin(false);
      },
      error: (err: any) => this.api.exceptionHandling(err)
    });
  }

  // ── Empty bin (confirm modal) ──
  openEmpty() { this.emptyModule = this.config.module || ''; $('#emptyModal').modal('show'); }
  cancelEmpty() { $('#emptyModal').modal('hide'); }
  confirmEmpty() {
    const payload: any = {};
    if (this.emptyModule) payload.module = this.emptyModule;
    this.api.post('recycle/emptyBin', payload).subscribe({
      next: (res: any) => {
        $('#emptyModal').modal('hide');
        this.api.successMessage(res?.message || 'Bin emptied!');
        this.loadBin(false);
      },
      error: (err: any) => this.api.exceptionHandling(err)
    });
  }

  // ── Pagination ──
  getTotalPages(): number { return Math.ceil((+this.config.totalItems || 0) / (+this.config.limit || 25)); }
  getPages(): number[] { return Array.from({ length: this.getTotalPages() }, (_, i) => i + 1); }
  pageChanged(page: number) {
    if (page < 1 || page > this.getTotalPages()) return;
    this.config.currentPage = page; this.loadBin(true);
  }

}