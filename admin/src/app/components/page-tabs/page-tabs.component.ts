// Row of open pages under the header. Logic lives in services/page-tabs/page-tabs.service.ts.

import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { PageTab, PageTabsService } from '../../services/page-tabs/page-tabs.service';

@Component({
  selector: 'app-page-tabs',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './page-tabs.component.html',
  styleUrl: './page-tabs.component.scss'
})
export class PageTabsComponent implements OnInit {
  constructor(public tabs: PageTabsService) {}

  ngOnInit(): void { this.tabs.start(); }

  trackKey(_: number, t: PageTab) { return t.key; }

  /** middle-click closes a tab, like a browser */
  onAux(t: PageTab, ev: MouseEvent) { if (ev.button === 1) this.tabs.close(t, ev); }
}
