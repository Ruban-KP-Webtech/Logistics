import { Component } from '@angular/core';
import { RouterOutlet, NavigationEnd, Router } from '@angular/router';
import { HeaderComponent } from "./layouts/header/header.component";
import { SidebarComponent } from "./layouts/sidebar/sidebar.component";
import { FooterComponent } from './layouts/footer/footer.component';
import { CustomToastrComponent } from "./components/custom-toastr/custom-toastr.component";
import { filter } from 'rxjs';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TooltipService } from './services/tooltip/tooltip.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, HeaderComponent, SidebarComponent, FooterComponent, CustomToastrComponent, CommonModule, FormsModule],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss'
})
export class AppComponent {
  title = 'admin-28-04';


  shouldShowHeader = true;
  shouldShowSidebar = true;
  shouldShowFooter = true;

  constructor(private router: Router, private tooltipService: TooltipService) {}



  ngOnInit() {

    // sidebar open / collapsed: the header's ☰ button sets <html data-toggled="icon-overlay-close"> when collapsed
    const html = document.documentElement;
    const read = () => { this.sidebarOpen = html.getAttribute('data-toggled') !== 'icon-overlay-close'; };
    read();
    new MutationObserver(read).observe(html, { attributes: true, attributeFilter: ['data-toggled'] });
    try { this.tipHidden = sessionStorage.getItem('sidebarTipHidden') === '1' || localStorage.getItem('sidebarTipNever') === '1'; } catch { /* storage blocked */ }
  // const defaultRGB = '48, 139, 211';

  const defaultRGB = '1, 104, 221';


  // 🔧 Set localStorage and log
  localStorage.setItem('primaryRGB', defaultRGB);
  // console.log('localStorage primaryRGB set to:', defaultRGB);

  // 🔧 Apply CSS variable and log
  document.documentElement.style.setProperty('--primaryRGB', defaultRGB);
  // console.log('Applied --primaryRGB to documentElement:', getComputedStyle(document.documentElement).getPropertyValue('--primaryRGB'));

  // 🔧 Route handling
  this.router.events.pipe(
    filter(event => event instanceof NavigationEnd)
  ).subscribe((event: NavigationEnd) => {
    const currentPath = event.urlAfterRedirects.split('?')[0];
    const token = localStorage.getItem('token');
    const publicRoutes = ['/login', '/forget-password', '/reset-password'];

    // console.log('NavigationEnd:', currentPath);

    if (!token && !publicRoutes.includes(currentPath)) {
      console.log('No token, redirecting to /login');
      this.router.navigate(['/login']);
    }

    const knownRoutes = this.router.config
      .map(r => `/${r.path}`)
      .filter(path => path !== '/**');

    const isKnownRoute = knownRoutes.includes(currentPath);

    // console.log('isKnownRoute:', isKnownRoute);

    this.shouldShowHeader = isKnownRoute && !publicRoutes.includes(currentPath);
    this.shouldShowSidebar = isKnownRoute && !publicRoutes.includes(currentPath);
    this.shouldShowFooter = isKnownRoute && !publicRoutes.includes(currentPath);

    // console.log('Header:', this.shouldShowHeader, 'Sidebar:', this.shouldShowSidebar, 'Footer:', this.shouldShowFooter);
  });
}


  ngAfterViewInit(): void {
    this.tooltipService.initializeTooltips();
    // Upper-case everything typed into text boxes, so the saved data matches what the screen shows.
    // Runs in the capture phase, i.e. before Angular's form controls read the value.
    document.addEventListener('input', this.toUpper, true);
  }

  // ── "close the sidebar for the full table width" tip ──
  sidebarOpen = true;
  tipHidden = false;
  get showSidebarTip(): boolean {
    return this.shouldShowSidebar && this.sidebarOpen && !this.tipHidden && window.innerWidth >= 992;   // desktop only
  }
  closeSidebarNow() { document.getElementById('menuToggleBtn')?.click(); }
  hideSidebarTip(forever = false) {
    this.tipHidden = true;
    try { forever ? localStorage.setItem('sidebarTipNever', '1') : sessionStorage.setItem('sidebarTipHidden', '1'); } catch { /* storage blocked */ }
  }

  private toUpper = (ev: Event) => {
    const el = ev.target as HTMLInputElement | HTMLTextAreaElement;
    if (!el || !(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return;
    if (el instanceof HTMLInputElement && !['text', 'search', ''].includes((el.getAttribute('type') || '').toLowerCase())) return;
    const id = `${el.getAttribute('formcontrolname') || ''} ${el.getAttribute('name') || ''} ${el.id || ''}`.toLowerCase();
    if (/mail|password|username|url|website/.test(id) || el.closest('.keep-case')) return;
    const v = el.value, up = v.toUpperCase();
    if (v === up) return;
    const a = el.selectionStart, b = el.selectionEnd;
    el.value = up;
    try { if (a !== null && b !== null) el.setSelectionRange(a, b); } catch { /* not every input supports selection */ }
  };
  

   }
