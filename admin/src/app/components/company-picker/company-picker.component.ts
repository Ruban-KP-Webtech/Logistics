import { CommonModule } from '@angular/common';
import { AfterViewInit, Component, ElementRef, EventEmitter, forwardRef, HostListener, Input, OnDestroy, Output, ViewChild } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

/**
 * Type-ahead company picker for booking party fields.
 *   <app-company-picker formControlName="shipper" [companies]="companiesByType['SHIPPER']"
 *                       (picked)="..." (add)="..."></app-company-picker>
 * The form value is the company name (text). Typing filters the list
 * (name, short code, branch city, GSTIN); ↑/↓ + Enter or click picks.
 */
@Component({
  selector: 'app-company-picker',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './company-picker.component.html',
  styleUrl: './company-picker.component.scss',
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => CompanyPickerComponent), multi: true }],
})
export class CompanyPickerComponent implements ControlValueAccessor, AfterViewInit, OnDestroy {
  @Input() companies: any[] = [];
  @Input() readonly = false;
  @Input() showAdd = true;
  @Input() placeholder = 'Type to search…';
  @Output() picked = new EventEmitter<any | null>();   // company, or null when the text matches none
  @Output() add = new EventEmitter<string>();           // "+" clicked (passes the typed text)

  @ViewChild('box') box!: ElementRef<HTMLInputElement>;

  value = '';
  open = false;
  active = 0;
  disabled = false;
  panelStyle: any = {};

  private onChange: (v: any) => void = () => {};
  private onTouched: () => void = () => {};

  constructor(private host: ElementRef) {}

  // ── ControlValueAccessor ──
  writeValue(v: any): void { this.value = v ?? ''; }
  registerOnChange(fn: any): void { this.onChange = fn; }
  registerOnTouched(fn: any): void { this.onTouched = fn; }
  setDisabledState(d: boolean): void { this.disabled = d; }

  get locked() { return this.readonly || this.disabled; }

  /** best matches first: name starts with → word starts with → contains → city / code / GSTIN */
  get results(): any[] {
    const q = this.value.trim().toUpperCase();
    const list = this.companies || [];
    if (!q) return list.slice(0, 50);
    const score = (c: any) => {
      const n = `${c.companyName || ''}`.toUpperCase();
      if (n === q) return 0;
      if (n.startsWith(q)) return 1;
      if (n.split(/[\s.,&()-]+/).some(w => w.startsWith(q))) return 2;
      if (n.includes(q)) return 3;
      if (`${c.companyCode || ''}`.toUpperCase().includes(q)) return 4;
      if ((c.branches || []).some((b: any) => `${b.city || ''}`.toUpperCase().includes(q))) return 5;
      if ((c.branches || []).some((b: any) => `${b.gstin || ''} ${b.vatNo || ''}`.toUpperCase().includes(q))) return 6;
      return 99;
    };
    return list.map(c => ({ c, s: score(c) })).filter(x => x.s < 99)
      .sort((a, b) => a.s - b.s || `${a.c.companyName}`.localeCompare(`${b.c.companyName}`))
      .slice(0, 50).map(x => x.c);
  }

  get exactMatch(): any {
    const q = this.value.trim().toUpperCase();
    return (this.companies || []).find(c => c.companyName === q) || null;
  }

  cities(c: any) { return (c.branches || []).map((b: any) => b.city).join(', '); }
  /** SHIPPER → Shipper, OVERSEAS_AGENT → Overseas Agent (shown as tags; the type does not limit the list) */
  typeLabel(t: string) { return `${t || ''}`.split('_').map(w => w === 'CHA' || w === 'CFS' ? w : w.charAt(0) + w.slice(1).toLowerCase()).join(' '); }
  /** default branch's GSTIN (domestic) or VAT No (overseas) */
  gstin(c: any) {
    const b = (c.branches || []).find((x: any) => x.isDefault) || (c.branches || [])[0];
    return c.companyCategory === 'OVERSEAS' ? (b?.vatNo ? `VAT ${b.vatNo}` : '') : (b?.gstin || '');
  }

  /** split the name around the typed text so it can be highlighted */
  parts(name: string): string[] {
    const q = this.value.trim();
    if (!q) return [name, '', ''];
    const i = name.toUpperCase().indexOf(q.toUpperCase());
    return i < 0 ? [name, '', ''] : [name.slice(0, i), name.slice(i, i + q.length), name.slice(i + q.length)];
  }

  // ── typing / opening ──
  onInput(ev: Event) {
    this.value = (ev.target as HTMLInputElement).value.toUpperCase();
    this.onChange(this.value);
    this.active = 0;
    this.show();
  }

  show() {
    if (this.locked) return;
    const r = this.box.nativeElement.getBoundingClientRect();
    const below = window.innerHeight - r.bottom;
    const up = below < 260 && r.top > below;
    // fixed position so the list is never clipped by the modal's scroll area
    this.panelStyle = up
      ? { left: `${r.left}px`, width: `${Math.max(r.width, 340)}px`, bottom: `${window.innerHeight - r.top + 2}px` }
      : { left: `${r.left}px`, width: `${Math.max(r.width, 340)}px`, top: `${r.bottom + 2}px` };
    this.open = true; this.openedAt = Date.now();
  }

  toggle() {
    if (this.locked) return;
    if (this.open) { this.close(); return; }
    this.box.nativeElement.focus();
    this.show();
  }

  close() {
    if (!this.open) return;
    this.open = false;
    this.onTouched();
    // leaving the field: link to a company if the text is an exact name, otherwise report "none"
    this.picked.emit(this.exactMatch);
  }

  choose(c: any) {
    this.value = c.companyName;
    this.onChange(this.value);
    this.open = false;
    this.onTouched();
    this.picked.emit(c);
  }

  clear() {
    this.value = '';
    this.onChange('');
    this.picked.emit(null);
    this.box.nativeElement.focus();
    this.show();
  }

  onKey(ev: KeyboardEvent) {
    const n = this.results.length;
    if (ev.key === 'ArrowDown') { ev.preventDefault(); if (!this.open) this.show(); else this.active = Math.min(this.active + 1, n - 1); this.scrollActive(); }
    else if (ev.key === 'ArrowUp') { ev.preventDefault(); this.active = Math.max(this.active - 1, 0); this.scrollActive(); }
    else if (ev.key === 'Enter') { if (this.open && n) { ev.preventDefault(); this.choose(this.results[this.active]); } }
    else if (ev.key === 'Escape') { if (this.open) { ev.stopPropagation(); ev.preventDefault(); this.close(); } }
    else if (ev.key === 'Tab') { this.close(); }
  }

  private scrollActive() {
    setTimeout(() => this.host.nativeElement.querySelector('.cp-item.active')?.scrollIntoView({ block: 'nearest' }));
  }

  @HostListener('document:mousedown', ['$event'])
  onDocDown(ev: MouseEvent) {
    if (this.open && !this.host.nativeElement.contains(ev.target as Node)) this.close();
  }

  @HostListener('window:resize')
  onResize() { if (this.open) this.show(); }

  // any scroll outside the list (page, popup body, table …) closes it — scroll events don't bubble,
  // so listen in the capture phase on window to catch scrolls inside modals too
  private openedAt = 0;
  private onAnyScroll = (ev: Event) => {
    if (!this.open || Date.now() - this.openedAt < 400) return;   // the browser may scroll the input into view as it opens
    const panel = this.host.nativeElement.querySelector('.cp-panel');
    if (panel && ev.target instanceof Node && panel.contains(ev.target)) return;   // scrolling the list itself
    this.close();
  };
  ngOnDestroy(): void { window.removeEventListener('scroll', this.onAnyScroll, true); }
  ngAfterViewInit(): void { window.addEventListener('scroll', this.onAnyScroll, true); }
}
