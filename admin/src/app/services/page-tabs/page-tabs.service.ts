// Page tabs — the row of open pages under the header (like browser tabs).
//
//   • Every page you open gets a tab. Click a tab to go back to that page exactly as you left it
//     (filters, list page, scroll …) — the page is kept alive in the background, not reloaded.
//   • If a popup was open when you left (e.g. a booking, and you went to its Bill of Lading),
//     the page can reopen it when you come back: a page that has an  onTabReturn(modalId)  method
//     gets told which popup was open, and reloads it fresh from the server.
//   • Opening a page from a link that carries details (?bookingNo=… / ?bill=… / ?bl=…) always
//     opens it fresh, so "Create Bill", "Open BL", "Open Booking" keep working as before.
//   • Closing a tab throws that page away; opening it again starts fresh.
//
// Pieces: TAB_STATE (shared by the two classes below), PageTabsReuseStrategy (keeps pages alive,
// registered in app.config.ts) and PageTabsService (the list of tabs, used by <app-page-tabs>).

import { Injectable, NgZone } from '@angular/core';
import { ActivatedRouteSnapshot, DetachedRouteHandle, NavigationCancel, NavigationEnd, NavigationError, NavigationStart, Route, RouteReuseStrategy, Router } from '@angular/router';

declare var $: any;

export interface PageTab { key: string; url: string; label: string; icon: string; hint: string; }

/** most tabs kept open; opening one more closes the one used longest ago */
const MAX_TABS = 12;
const STORE_KEY = 'pageTabs';

/** name + icon shown on each tab, by route path */
const PAGES: Record<string, [string, string]> = {
  'home':                   ['Dashboard',              'ri-dashboard-line'],
  'leads':                  ['Leads',                  'ri-user-star-line'],
  'enquiry':                ['Enquiry',                'ri-question-answer-line'],
  'quotation':              ['Quotation',              'ri-file-list-3-line'],
  'buy-rate-master':        ['Buy Rate Master',        'ri-price-tag-3-line'],
  'exp-contract':           ['Export Contract',        'ri-file-paper-2-line'],
  'exp-booking':            ['Export Booking',         'ri-calendar-check-line'],
  'old-exp-booking':        ['Old Export Booking',     'ri-calendar-line'],
  'exp-shipping-bill':      ['Shipping Bill',          'ri-file-text-line'],
  'exp-billing':            ['Export Billing',         'ri-bill-line'],
  'exp-airway-bill':        ['Airway Bill',            'ri-flight-takeoff-line'],
  'exp-bill-of-lading':     ['Bill of Lading',         'ri-ship-2-line'],
  'imp-contract':           ['Contract IMP',           'ri-file-paper-2-line'],
  'imp-booking':            ['Booking IMP',            'ri-download-2-line'],
  'imp-bill-entry':         ['Bill of Entry',          'ri-file-text-line'],
  'imp-billing':            ['Billing CHA',            'ri-bill-line'],
  'companies':              ['Companies',              'ri-building-line'],
  'port-master':            ['Port Master',            'ri-anchor-line'],
  'vessel-master':          ['Vessel Master',          'ri-ship-line'],
  'export-charge-types':    ['Export Charge Types',    'ri-money-dollar-circle-line'],
  'quotation-charge-types': ['Quotation Charge Types', 'ri-money-dollar-circle-line'],
  'dropdown-options':       ['Dropdown Options',       'ri-list-check'],
  'custom-report':          ['Custom Report',          'ri-bar-chart-box-line'],
  'accounts':               ['Accounts',               'ri-wallet-3-line'],
  'administrator':          ['Administrator',          'ri-admin-line'],
  'employees':              ['Employees',              'ri-team-line'],
  'logs':                   ['Logs',                   'ri-history-line'],
  'recycle-bin':            ['Recycle Bin',            'ri-delete-bin-6-line'],
};

/** shared between the reuse strategy (no DI — the Router needs it before anything else exists) and the service */
const TAB_STATE = {
  handles: new Map<string, DetachedRouteHandle>(),   // pages kept alive in the background, by route path
  open: new Set<string>(),                            // route paths that have a tab
  closing: new Set<string>(),                         // tab being closed while it is on screen → don't keep it
  switching: false,                                   // this navigation is a tab click → always reuse the kept page
  leftModal: {} as Record<string, string>,            // popup that was open when we left each page
  hints: {} as Record<string, string>,                // small text on the tab (booking no …) while that popup is remembered
  returned: null as null | { key: string; instance: any },   // the page that was just brought back
};

/** only signed-in pages (routes with a guard) get tabs */
function isTabRoute(r: Route | null | undefined): boolean {
  return !!r && !!r.canActivate && r.path !== '**' && !!r.component;
}

/** throw away a kept page */
function destroyHandle(h: DetachedRouteHandle | undefined | null) {
  try { (h as any)?.componentRef?.destroy(); } catch { /* already gone */ }
}

// ─────────────────────────────────────────────────────────────────────────────
// Keeps each page alive while it has a tab
// ─────────────────────────────────────────────────────────────────────────────
export class PageTabsReuseStrategy implements RouteReuseStrategy {
  private key(r: ActivatedRouteSnapshot) { return r.routeConfig?.path ?? ''; }

  shouldDetach(r: ActivatedRouteSnapshot): boolean {
    const k = this.key(r);
    return isTabRoute(r.routeConfig) && TAB_STATE.open.has(k) && !TAB_STATE.closing.has(k);
  }

  store(r: ActivatedRouteSnapshot, handle: DetachedRouteHandle | null): void {
    const k = this.key(r);
    if (!handle) { TAB_STATE.handles.delete(k); return; }   // Angular clears the slot after bringing a page back
    const old = TAB_STATE.handles.get(k);
    if (old && old !== handle) destroyHandle(old);
    TAB_STATE.handles.set(k, handle);
    // tab text while a popup is remembered (e.g. the booking no.)
    const inst = (handle as any)?.componentRef?.instance;
    try { TAB_STATE.hints[k] = TAB_STATE.leftModal[k] && typeof inst?.tabHint === 'function' ? `${inst.tabHint() || ''}` : ''; }
    catch { TAB_STATE.hints[k] = ''; }
  }

  shouldAttach(r: ActivatedRouteSnapshot): boolean {
    const k = this.key(r);
    const h = TAB_STATE.handles.get(k);
    if (!h || !isTabRoute(r.routeConfig)) return false;
    // a link with details (?bookingNo=… / ?bill=…) opens the page fresh — unless it is a tab click
    const fresh = !TAB_STATE.switching && r.queryParamMap.keys.length > 0;
    if (fresh) { TAB_STATE.handles.delete(k); destroyHandle(h); delete TAB_STATE.leftModal[k]; TAB_STATE.hints[k] = ''; return false; }
    return true;
  }

  retrieve(r: ActivatedRouteSnapshot): DetachedRouteHandle | null {
    const k = this.key(r);
    const h = TAB_STATE.handles.get(k) || null;
    if (h) TAB_STATE.returned = { key: k, instance: (h as any)?.componentRef?.instance };
    return h;
  }

  shouldReuseRoute(future: ActivatedRouteSnapshot, curr: ActivatedRouteSnapshot): boolean {
    return future.routeConfig === curr.routeConfig;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// The list of tabs
// ─────────────────────────────────────────────────────────────────────────────
@Injectable({ providedIn: 'root' })
export class PageTabsService {
  tabs: PageTab[] = [];
  activeKey = '';
  private used: Record<string, number> = {};          // last time each tab was on screen (to close the oldest)

  // popups open on the current page: id → time opened / time closed
  private openModals = new Map<string, number>();
  private closedModals = new Map<string, { opened: number; closed: number }>();
  private started = false;

  constructor(private router: Router, private zone: NgZone) {}

  /** called once by <app-page-tabs> */
  start() {
    if (this.started) return;
    this.started = true;
    this.restore();
    this.watchModals();

    this.router.events.subscribe(ev => {
      if (ev instanceof NavigationStart) this.rememberModal();
      if (ev instanceof NavigationEnd) { this.onArrive(ev.urlAfterRedirects); this.afterNavigation(); }
      if (ev instanceof NavigationCancel || ev instanceof NavigationError) { TAB_STATE.closing.clear(); TAB_STATE.returned = null; this.afterNavigation(); }
    });
    // the header (and this bar) appear after the first page has opened → give that page its tab now
    if (this.router.navigated) this.onArrive(this.router.url);
  }

  // ── tabs ──
  go(t: PageTab) {
    if (t.key === this.activeKey) return;
    TAB_STATE.switching = true;
    this.router.navigateByUrl(t.url);
  }

  close(t: PageTab, ev?: Event) {
    ev?.stopPropagation(); ev?.preventDefault();
    const i = this.tabs.findIndex(x => x.key === t.key);
    if (i < 0) return;
    if (t.key !== this.activeKey) { this.drop(t.key); this.save(); return; }
    // closing the page on screen: move to the tab beside it, and don't keep this page
    const next = this.tabs[i + 1] || this.tabs[i - 1];
    TAB_STATE.closing.add(t.key);
    this.drop(t.key);
    this.save();
    if (next) { TAB_STATE.switching = true; this.router.navigateByUrl(next.url); }
    else this.router.navigateByUrl('/home');
  }

  closeOthers() {
    this.tabs.filter(t => t.key !== this.activeKey).forEach(t => this.drop(t.key));
    this.save();
  }

  private drop(key: string) {
    this.tabs = this.tabs.filter(t => t.key !== key);
    TAB_STATE.open.delete(key);
    destroyHandle(TAB_STATE.handles.get(key));
    TAB_STATE.handles.delete(key);
    delete TAB_STATE.leftModal[key]; delete TAB_STATE.hints[key]; delete this.used[key];
  }

  /** after every page change: add / update the tab of the page on screen */
  private onArrive(url: string) {
    const key = url.split(/[?#]/)[0].replace(/^\/+/, '').split('/')[0];
    const route = this.router.config.find(r => r.path === key);
    if (!isTabRoute(route)) {
      // login / forgot password … → signed out: forget every tab
      if (['', 'login', 'forget-password', 'reset-password'].includes(key)) this.clearAll();
      this.activeKey = '';
      return;
    }
    TAB_STATE.closing.clear();
    const [label, icon] = PAGES[key] || [key.split('-').join(' '), 'ri-file-line'];
    let tab = this.tabs.find(t => t.key === key);
    if (!tab) {
      tab = { key, url, label, icon, hint: '' };
      this.tabs.push(tab);
      TAB_STATE.open.add(key);
    }
    tab.url = url;
    this.activeKey = key;
    this.used[key] = Date.now();

    const back = TAB_STATE.returned && TAB_STATE.returned.key === key ? TAB_STATE.returned : null;
    TAB_STATE.returned = null;
    if (back) {
      // page brought back: let it reopen the popup that was open when we left
      const modal = TAB_STATE.leftModal[key] || null;
      delete TAB_STATE.leftModal[key];
      tab.hint = '';
      TAB_STATE.hints[key] = '';
      setTimeout(() => { try { back.instance?.onTabReturn?.(modal); } catch (e) { console.error('[page tabs] onTabReturn', e); } });
    } else {
      delete TAB_STATE.leftModal[key];   // opened fresh
      tab.hint = '';
    }
    // hints of the pages we left
    this.tabs.forEach(t => { if (t.key !== key) t.hint = TAB_STATE.hints[t.key] || ''; });

    // too many tabs → close the one not used for longest
    while (this.tabs.length > MAX_TABS) {
      const oldest = this.tabs.filter(t => t.key !== key).sort((a, b) => (this.used[a.key] || 0) - (this.used[b.key] || 0))[0];
      if (!oldest) break;
      this.drop(oldest.key);
    }
    this.save();
  }

  private afterNavigation() {
    TAB_STATE.switching = false;
    this.openModals.clear();
    this.closedModals.clear();
  }

  private clearAll() {
    [...this.tabs].forEach(t => this.drop(t.key));
    this.tabs = [];
    TAB_STATE.handles.forEach(h => destroyHandle(h));
    TAB_STATE.handles.clear(); TAB_STATE.open.clear();
    try { sessionStorage.removeItem(STORE_KEY); } catch { /* storage blocked */ }
  }

  // ── which popup was open when we left a page ──
  private watchModals() {
    if (typeof $ !== 'function') return;
    const id = (e: any) => {
      const el = e?.target as HTMLElement;
      if (!el?.id || !el.classList?.contains('modal')) return '';
      if (el.closest('app-header, app-sidebar, app-page-tabs')) return '';   // logout etc.
      return el.id;
    };
    $(document).on('show.bs.modal.pagetabs', (e: any) => { const m = id(e); if (m) { this.openModals.set(m, Date.now()); this.closedModals.delete(m); } });
    $(document).on('hide.bs.modal.pagetabs', (e: any) => {
      const m = id(e); if (!m) return;
      this.closedModals.set(m, { opened: this.openModals.get(m) || 0, closed: Date.now() });
      this.openModals.delete(m);
    });
  }

  /** on leaving a page: the first-opened popup that is still open, or was closed just now on the way out */
  private rememberModal() {
    const key = this.activeKey;
    if (!key) return;
    const now = Date.now();
    const list: [string, number][] = [...this.openModals.entries()];
    this.closedModals.forEach((v, k) => { if (now - v.closed < 1500) list.push([k, v.opened]); });
    list.sort((a, b) => a[1] - b[1]);
    if (list.length) TAB_STATE.leftModal[key] = list[0][0];
    else delete TAB_STATE.leftModal[key];
  }

  // ── keep the tab list over a page reload (the pages themselves start fresh) ──
  private save() {
    try { sessionStorage.setItem(STORE_KEY, JSON.stringify(this.tabs.map(t => ({ key: t.key, url: t.url })))); } catch { /* storage blocked */ }
  }
  private restore() {
    let saved: { key: string; url: string }[] = [];
    try { saved = JSON.parse(sessionStorage.getItem(STORE_KEY) || '[]'); } catch { saved = []; }
    if (!Array.isArray(saved)) return;
    saved.forEach(s => {
      if (!s?.key || !isTabRoute(this.router.config.find(r => r.path === s.key)) || this.tabs.some(t => t.key === s.key)) return;
      const [label, icon] = PAGES[s.key] || [s.key.split('-').join(' '), 'ri-file-line'];
      this.tabs.push({ key: s.key, url: s.url || `/${s.key}`, label, icon, hint: '' });
      TAB_STATE.open.add(s.key);
    });
  }
}
