import { CommonModule } from '@angular/common';
import { Component, OnInit, OnDestroy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { ApiService } from '../../services/api/api.service';
import { StorageService } from '../../services/storage/storage.service';

import ApexCharts from 'apexcharts';

/**
 * Home dashboard — the whole business for one financial year (CRM-style layout of the Zynix theme):
 *   KPI cards with sparklines · Business Analysis bars · Follow-ups · Shipments radar ·
 *   Top Customers · Prospects donut · Recent Bookings · Bills Report · Recent Activity
 * Data: POST dashboard/summary { financialYear }
 */
@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './home-page.component.html',
  styleUrl: './home-page.component.scss'
})
export class HomePageComponent implements OnInit, OnDestroy {

  isLoading = true;
  userName = '';
  financialYear = '';
  financialYears: string[] = [];

  d: any = null;                                   // dashboard/summary data
  fuTab: 'today' | 'upcoming' | 'overdue' = 'today';
  bkRange: 'today' | 'week' | 'year' = 'year';
  billPage = 1;
  readonly billPageSize = 6;

  private charts: any[] = [];
  private readonly palette = ['#7c5cfc', '#ff6a3d', '#21ce9c', '#23b7e5', '#f5b849', '#e6533c'];

  constructor(private api: ApiService, private storage: StorageService, private router: Router) {}

  ngOnInit(): void {
    const user = this.storage.getUserDetails();
    this.userName = user?.firstname || '';
    const now = new Date();
    const start = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
    for (let y = start; y >= start - 4; y--) this.financialYears.push(`${y}-${String(y + 1).slice(2)}`);
    this.financialYear = this.financialYears[0];
    this.load();
  }

  ngOnDestroy(): void { this.destroyCharts(); }

  /** Good morning / afternoon / evening */
  get greeting(): string {
    const h = new Date().getHours();
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  }

  load() {
    this.isLoading = true;
    this.api.post('dashboard/summary', { financialYear: this.financialYear }).subscribe({
      next: (r: any) => {
        this.d = r?.data || null;
        this.isLoading = false;
        this.billPage = 1;
        setTimeout(() => this.renderCharts(), 60);
      },
      error: (err: any) => { this.isLoading = false; this.d = null; this.api.exceptionHandling(err); },
    });
  }

  // ───────────────────────── formatting ─────────────────────────
  /** ₹ in Indian units: 1,23,456 → ₹1.23L, 2,50,00,000 → ₹2.50Cr */
  money(v: number, compact = true): string {
    const n = +v || 0, a = Math.abs(n), sign = n < 0 ? '-' : '';
    if (compact && a >= 1e7) return `${sign}₹${(a / 1e7).toFixed(2)}Cr`;
    if (compact && a >= 1e5) return `${sign}₹${(a / 1e5).toFixed(2)}L`;
    return `${sign}₹${a.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
  }
  kpiValue(k: any): string {
    if (k.format === 'money') return this.money(k.value);
    if (k.format === 'pct') return `${(+k.value || 0).toFixed(2)}%`;
    return (+k.value || 0).toLocaleString('en-IN');
  }
  initials(name: string): string {
    return `${name || '?'}`.replace(/[^A-Za-z0-9 ]/g, ' ').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
  }
  avatarColor(i: number): string { return ['primary', 'secondary', 'success', 'info', 'warning', 'danger'][i % 6]; }

  // ───────────────────────── follow-ups ─────────────────────────
  get followups(): any[] { return this.d?.followups?.[this.fuTab] || []; }
  prospectBadge(p: string): string {
    return ({ HOT: 'bg-danger-transparent', WARM: 'bg-warning-transparent', COLD: 'bg-info-transparent', LOST: 'bg-dark-transparent' } as any)[p] || 'bg-light text-muted';
  }

  // ───────────────────────── prospects ─────────────────────────
  get prospectTotal(): number { return (this.d?.prospects || []).reduce((s: number, p: any) => s + p.leads + p.enquiries, 0); }
  prospectColor(i: number): string { return ['#e6533c', '#f5b849', '#23b7e5', '#8c9097', '#7c5cfc'][i % 5]; }

  // ───────────────────────── recent bookings ─────────────────────────
  get bookingsShown(): any[] {
    const all = this.d?.recentBookings || [];
    const today = new Date().toISOString().slice(0, 10);
    if (this.bkRange === 'today') return all.filter((b: any) => b.date === today).slice(0, 6);
    if (this.bkRange === 'week') {
      const w = new Date(); w.setDate(w.getDate() - 6);
      const from = w.toISOString().slice(0, 10);
      return all.filter((b: any) => b.date >= from && b.date <= today).slice(0, 6);
    }
    return all.slice(0, 6);
  }
  statusBadge(s: string): string {
    return ({ CONFIRMED: 'bg-success-transparent', CLOSED: 'bg-primary-transparent', DRAFT: 'bg-warning-transparent', CANCELLED: 'bg-danger-transparent',
              FINAL_BILL: 'bg-success-transparent', PRINTED_BILL: 'bg-primary-transparent', DRAFT_BILL: 'bg-warning-transparent',
              CANCELLED_BILL: 'bg-danger-transparent' } as any)[s] || 'bg-light text-muted';
  }
  statusText(s: string): string { return `${s || ''}`.replace(/_BILL$/, '').replace(/_/g, ' '); }
  modeIcon(m: string): string { return m === 'AIR' ? 'ri-plane-line' : m === 'OTHERS' ? 'ri-truck-line' : 'ri-ship-line'; }
  openBooking(b: any) { this.router.navigate([b.module === 'IMP' ? '/imp-booking' : '/exp-booking']); }

  // ───────────────────────── bills report ─────────────────────────
  get billPages(): number { return Math.max(1, Math.ceil((this.d?.billsReport?.length || 0) / this.billPageSize)); }
  get billsShown(): any[] {
    const s = (this.billPage - 1) * this.billPageSize;
    return (this.d?.billsReport || []).slice(s, s + this.billPageSize);
  }
  openBill(b: any) {
    this.router.navigate([b.module === 'IMP' ? '/imp-billing' : '/exp-billing'], { queryParams: { bookingNo: b.bookingNo, bill: b.id } });
  }

  // ───────────────────────── activity ─────────────────────────
  activityColor(t: string): string {
    return ({ lead: 'primary', enquiry: 'info', quotation: 'warning', booking: 'success', bill: 'secondary' } as any)[t] || 'primary';
  }

  // ───────────────────────── charts (ApexCharts) ─────────────────────────
  private destroyCharts() { this.charts.forEach(c => { try { c.destroy(); } catch {} }); this.charts = []; }
  private mount(sel: string, opts: any) {
    const el = document.querySelector(sel) as HTMLElement | null;
    if (!el) return;
    el.innerHTML = '';
    const c = new ApexCharts(el, opts);
    c.render();
    this.charts.push(c);
  }

  private renderCharts() {
    if (!this.d) return;
    this.destroyCharts();
    const font = getComputedStyle(document.body).fontFamily || 'inherit';
    const months = this.d.months;

    // KPI sparklines
    (this.d.kpis || []).forEach((k: any, i: number) => {
      const color = this.palette[i];
      this.mount(`#kpi-spark-${i}`, {
        chart: { type: 'area', height: 56, sparkline: { enabled: true }, fontFamily: font, animations: { enabled: false } },
        series: [{ name: k.label, data: (k.spark || []).slice(0, (this.d.curIdx ?? 11) + 1) }],   // up to this month
        stroke: { curve: 'smooth', width: 1.6 },
        fill: { type: 'gradient', gradient: { shadeIntensity: 1, opacityFrom: 0.28, opacityTo: 0.02, stops: [0, 95] } },
        colors: [color],
        tooltip: { x: { show: true, formatter: (_: any, o: any) => months[o.dataPointIndex] },
                   y: { formatter: (v: number) => k.format === 'money' ? this.money(v, false) : k.format === 'pct' ? `${v}%` : `${v}`, title: { formatter: () => '' } } },
      });
    });

    // Business analysis — stacked monthly bars
    const mm = this.d.monthly;
    this.mount('#business-analysis', {
      chart: { type: 'bar', height: 302, stacked: true, toolbar: { show: false }, fontFamily: font },
      series: [
        { name: 'Export Bookings', data: mm.exportBookings },
        { name: 'Import Bookings', data: mm.importBookings },
        { name: 'Quotations', data: mm.quotations },
      ],
      colors: [this.palette[0], this.palette[1], this.palette[2]],
      plotOptions: { bar: { columnWidth: '22%', borderRadius: 3, borderRadiusApplication: 'around', borderRadiusWhenStacked: 'all' } },
      dataLabels: { enabled: false },
      legend: { position: 'top', horizontalAlign: 'center', markers: { size: 5, shape: 'square' }, fontSize: '12px' },
      grid: { borderColor: 'rgba(119,119,142,.12)', strokeDashArray: 3 },
      xaxis: { categories: months, axisBorder: { show: false }, axisTicks: { show: false }, labels: { style: { colors: '#8c9097', fontSize: '11px' } } },
      yaxis: { labels: { style: { colors: '#8c9097', fontSize: '11px' }, formatter: (v: number) => `${Math.round(v)}` } },
      tooltip: { shared: true, intersect: false },
    });

    // Shipments overview — radar (export vs import by mode)
    const modes = this.d.modes || [];
    this.mount('#shipments-radar', {
      chart: { type: 'radar', height: 280, toolbar: { show: false }, fontFamily: font, offsetY: -6 },
      series: [
        { name: 'Export', data: modes.map((m: any) => m.export) },
        { name: 'Import', data: modes.map((m: any) => m.import) },
      ],
      labels: modes.map((m: any) => m.mode),
      colors: [this.palette[0], this.palette[1]],
      stroke: { width: 1.5 },
      fill: { opacity: 0.25 },
      markers: { size: 3 },
      legend: { show: true, position: 'bottom', fontSize: '11px', markers: { size: 5 } },
      plotOptions: { radar: { polygons: { strokeColors: 'rgba(119,119,142,.15)', connectorColors: 'rgba(119,119,142,.15)' } } },
      yaxis: { show: false },
      xaxis: { labels: { style: { fontSize: '10px', colors: Array(modes.length).fill('#8c9097') } } },
    });

    // Prospects — donut (leads + enquiries)
    const pros = this.d.prospects || [];
    const total = this.prospectTotal;
    this.mount('#prospect-donut', {
      chart: { type: 'donut', height: 220, fontFamily: font },
      series: pros.length ? pros.map((p: any) => p.leads + p.enquiries) : [1],
      labels: pros.length ? pros.map((p: any) => p.prospect) : ['No data'],
      colors: pros.length ? pros.map((_: any, i: number) => this.prospectColor(i)) : ['#e9edf4'],
      legend: { show: false },
      dataLabels: { enabled: false },
      stroke: { width: 3, colors: ['transparent'] },
      tooltip: { enabled: !!pros.length },
      plotOptions: { pie: { expandOnClick: false, donut: { size: '78%', labels: { show: true,
        name: { show: true, fontSize: '13px', color: '#8c9097', offsetY: -4 },
        value: { show: true, fontSize: '22px', fontWeight: 600, offsetY: 6 },
        total: { show: true, label: 'Prospects', color: '#8c9097', formatter: () => `${total}` } } } } },
    });
  }
}
