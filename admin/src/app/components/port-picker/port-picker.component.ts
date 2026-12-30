import { CommonModule } from '@angular/common';
import { AfterViewInit, Component, ElementRef, EventEmitter, forwardRef, HostListener, Input, OnDestroy, Output, ViewChild } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { ApiService } from '../../services/api/api.service';

/**
 * Port / location type-ahead (UN/LOCODE).
 *   <app-port-picker formControlName="originPort" mode="sea"></app-port-picker>
 *   <app-port-picker [(ngModel)]="bl.portOfLoading"></app-port-picker>
 * The value stays plain text in the existing format, e.g. "CHENNAI(INMAA),INDIA".
 * Typing searches the backend (port/search): our saved ports first, FreightUtils UN/LOCODE when
 * nothing is saved yet. Free text is still allowed for a place that is not in the list.
 */
@Component({
  selector: 'app-port-picker',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './port-picker.component.html',
  styleUrl: './port-picker.component.scss',
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => PortPickerComponent), multi: true }],
})
export class PortPickerComponent implements ControlValueAccessor, AfterViewInit, OnDestroy {
  @Input() mode: 'sea' | 'air' | '' = '';        // AIR → airports, SEA → sea ports / ICDs / inland
  @Input() readonly = false;
  @Input() size: 'sm' | '' = 'sm';                 // '' = normal height (forms with .form-control inputs)
  @Input() placeholder = 'Type port / city / code…';
  @Output() picked = new EventEmitter<any | null>();

  @ViewChild('box') box!: ElementRef<HTMLInputElement>;

  value = '';
  open = false;
  active = 0;
  disabled = false;
  loading = false;
  results: any[] = [];
  note = '';
  panelStyle: any = {};

  private timer: any;
  private seq = 0;
  private onChange: (v: any) => void = () => {};
  private onTouched: () => void = () => {};

  constructor(private host: ElementRef, private api: ApiService) {}

  writeValue(v: any): void { this.value = v ?? ''; }
  registerOnChange(fn: any): void { this.onChange = fn; }
  registerOnTouched(fn: any): void { this.onTouched = fn; }
  setDisabledState(d: boolean): void { this.disabled = d; }
  ngOnDestroy(): void { clearTimeout(this.timer); window.removeEventListener('scroll', this.onAnyScroll, true); }

  get locked() { return this.readonly || this.disabled; }

  /** search after the user stops typing for a moment (fewer API calls) */
  private search(immediate = false) {
    clearTimeout(this.timer);
    const run = () => {
      const q = this.value.trim(), my = ++this.seq;
      this.loading = true;
      this.api.post('port/search', { q, mode: this.mode, limit: 25 }).subscribe({
        next: (r: any) => {
          if (my !== this.seq) return;                 // an older answer arriving late
          this.loading = false;
          this.results = r?.data || [];
          this.note = r?.apiError && !this.results.length ? r.apiError : '';
          this.active = 0;
        },
        error: () => { if (my === this.seq) { this.loading = false; this.results = []; this.note = 'Port search failed'; } },
      });
    };
    immediate ? run() : (this.timer = setTimeout(run, 350));
  }

  parts(text: string): string[] {
    const q = this.value.trim();
    if (!q) return [text, '', ''];
    const i = text.toUpperCase().indexOf(q.toUpperCase());
    return i < 0 ? [text, '', ''] : [text.slice(0, i), text.slice(i, i + q.length), text.slice(i + q.length)];
  }
  fnLabel(p: any) { return `${p.functions || ''}`.split(',').filter(Boolean).join(' · '); }

  onInput(ev: Event) {
    this.value = (ev.target as HTMLInputElement).value.toUpperCase();
    this.onChange(this.value);
    this.show();
    this.search();
  }

  show() {
    if (this.locked) return;
    const r = this.box.nativeElement.getBoundingClientRect();
    const below = window.innerHeight - r.bottom;
    const up = below < 280 && r.top > below;
    this.panelStyle = up
      ? { left: `${r.left}px`, width: `${Math.max(r.width, 360)}px`, bottom: `${window.innerHeight - r.top + 2}px` }
      : { left: `${r.left}px`, width: `${Math.max(r.width, 360)}px`, top: `${r.bottom + 2}px` };
    if (!this.open) { this.open = true; this.openedAt = Date.now(); this.search(true); }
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
    const v = this.value.trim().toUpperCase();
    this.picked.emit(this.results.find(p => p.label === v || p.locode === v) || null);
  }

  choose(p: any) {
    this.value = p.label;
    this.onChange(this.value);
    this.open = false;
    this.onTouched();
    this.picked.emit(p);
    this.api.post('port/used', { id: p.id }).subscribe({ error: () => {} });   // most used ports come first next time
  }

  clear() {
    this.value = '';
    this.onChange('');
    this.picked.emit(null);
    this.box.nativeElement.focus();
    this.open = false;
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
    setTimeout(() => this.host.nativeElement.querySelector('.pp-item.active')?.scrollIntoView({ block: 'nearest' }));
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
    const panel = this.host.nativeElement.querySelector('.pp-panel');
    if (panel && ev.target instanceof Node && panel.contains(ev.target)) return;   // scrolling the list itself
    this.close();
  };
  ngAfterViewInit(): void { window.addEventListener('scroll', this.onAnyScroll, true); }
}
