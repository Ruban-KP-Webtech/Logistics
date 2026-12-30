import { Component, AfterViewInit, OnInit, OnDestroy, Inject, PLATFORM_ID } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterModule } from '@angular/router';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { StorageService } from '../../services/storage/storage.service';
import { NotificationCountService } from '../../services/notification-count/notification-count.service';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [RouterLink, RouterModule, RouterLinkActive, CommonModule],
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.scss'
})
export class SidebarComponent implements OnInit, AfterViewInit, OnDestroy {

  accountType: 'MAIN_ADMIN' | 'SUB_ADMIN' | 'SELLER' | null = null;
  isAdmin = false;
  perms: any = {};

  openSlide: string | null = null; // 'sales' | 'export' | 'import' | null

  // Map each parent slide to the route prefixes that belong to it
  private slideRouteMap: Record<string, string[]> = {
    sales: ['/leads', '/enquiry', '/quotation', '/buy-rate-master'],
    export: ['/exp-booking', '/exp-shipping-bill', '/exp-billing', '/exp-airway-bill', '/exp-bill-of-lading'],
    import: ['/imp-contract', '/imp-booking', '/imp-bill-entry', '/imp-billing'],
    masters: ['/companies', '/port-master', '/vessel-master', '/export-charge-types', '/quotation-charge-types', '/dropdown-options', '/custom-report'],
  };

  unreadCount = 0;
  private destroy$ = new Subject<void>();
  private layoutObserver?: MutationObserver;

  constructor(
    @Inject(PLATFORM_ID) private platformId: Object,
    private storage: StorageService,
    private notificationCountService: NotificationCountService,
    private router: Router
  ) {}

  ngOnInit() {
    const user = this.storage.getUserDetails();
    this.accountType = this.storage.getAccountType();
    this.isAdmin = Number(user?.is_admin ?? 0) === 1;

    let p: any = user?.permissions || user?.permission || {};
    if (typeof p === 'string') {
      try { p = JSON.parse(p); } catch { p = {}; }
    }
    this.perms = p || {};

    this.notificationCountService.unreadCount$
      .pipe(takeUntil(this.destroy$))
      .subscribe(count => {
        this.unreadCount = count;
      });

    // Set initial open slide based on current URL (e.g. on refresh)
    this.syncOpenSlideWithRoute(this.router.url);

    // Keep it in sync on every navigation too (covers link clicks, back/forward, etc.)
    this.router.events
      .pipe(takeUntil(this.destroy$))
      .subscribe(e => {
        if (e instanceof NavigationEnd) {
          this.syncOpenSlideWithRoute(e.urlAfterRedirects);
        }
      });
  }

  private syncOpenSlideWithRoute(url: string): void {
    const match = Object.keys(this.slideRouteMap).find(key =>
      this.slideRouteMap[key].some(prefix => url.startsWith(prefix))
    );
    if (match) {
      this.openSlide = match;
    }
    // if no match, leave openSlide as-is (don't force-close on unrelated routes)
  }

  canShow(moduleName: string): boolean {
    if (this.isAdmin) return true;
    if (this.accountType === 'SELLER') {
      return ['products', 'orders'].includes(moduleName);
    }
    return this.perms?.[moduleName]?.view === true || this.perms?.[moduleName] === true;
  }

  ngAfterViewInit() {
    if (!isPlatformBrowser(this.platformId)) return;

    this.setupSidebarScroll();
    this.setupMenuToggle();

    // Re-run after each route change (DOM/layout can reset on navigation)
    this.router.events
      .pipe(takeUntil(this.destroy$))
      .subscribe(e => {
        if (e instanceof NavigationEnd) {
          setTimeout(() => this.setupSidebarScroll(), 100);
          setTimeout(() => this.setupMenuToggle(), 500);
          setTimeout(() => this.syncSubmenuDom(), 550);
        }
      });

    // ✅ THE FIX for "horizontal <-> vertical toggle without refresh":
    this.layoutObserver = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === 'attributes' && m.attributeName === 'data-nav-layout') {
          console.log('🔁 [Sidebar] data-nav-layout changed → re-running setup');
          setTimeout(() => this.setupSidebarScroll(), 50);
          setTimeout(() => this.setupMenuToggle(), 500);
        }
      }
    });

    this.layoutObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-nav-layout']
    });

    // Initial DOM sync so the correct submenu is visually expanded on load
    setTimeout(() => this.syncSubmenuDom(), 0);
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.layoutObserver?.disconnect();
  }

  // Ensures the actual submenu <ul> is visually expanded/collapsed
  // to match this.openSlide (needed since we no longer rely on
  // routerLinkActive to toggle the "open" class / display).
  private syncSubmenuDom(): void {
    document.querySelectorAll<HTMLElement>('.slide.has-sub').forEach(li => {
      const key = li.getAttribute('data-slide-key');
      const submenu = li.querySelector('.slide-menu') as HTMLElement | null;
      if (!submenu) return;

      if (key === this.openSlide) {
        li.classList.add('open');
        submenu.style.display = 'block';
      } else {
        li.classList.remove('open');
        submenu.style.display = 'none';
      }
    });
  }

  private setupSidebarScroll(): void {
    const htmlTag = document.documentElement;
    const layout = htmlTag.getAttribute('data-nav-layout');
    const isHorizontal = layout === 'horizontal';

    console.log('🧭 [Sidebar] setupSidebarScroll → layout =', layout);

    const sidebarScroll = document.getElementById('sidebar-scroll');
    if (!sidebarScroll) {
      console.warn('❌ #sidebar-scroll not found');
      return;
    }

    if (isHorizontal) {
      sidebarScroll.onmouseenter = null;
      sidebarScroll.onmouseleave = null;
      this.enableHorizontalScroll();
    } else {
      sidebarScroll.onmouseenter = () => htmlTag.setAttribute('data-icon-overlay', 'open');
      sidebarScroll.onmouseleave = () => htmlTag.removeAttribute('data-icon-overlay');

      this.disableHorizontalScroll();
    }
  }

  private enableHorizontalScroll(): void {
    const menu = document.querySelector('.main-menu') as HTMLElement | null;
    if (!menu) {
      console.warn('❌ .main-menu not found — cannot enable horizontal scroll');
      return;
    }

    console.log('↔️ [Sidebar] horizontal scrollWidth:', menu.scrollWidth, '| clientWidth:', menu.clientWidth);

    if (!(menu as any).__wheelHandler) {
      const handler = (e: WheelEvent) => {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
          menu.scrollLeft += e.deltaY;
          e.preventDefault();
        }
      };
      (menu as any).__wheelHandler = handler;
      menu.addEventListener('wheel', handler, { passive: false });
    }

    const left = document.getElementById('slide-left');
    const right = document.getElementById('slide-right');

    if (left && !(left as any).__bound) {
      (left as any).__bound = true;
      left.addEventListener('click', () => menu.scrollBy({ left: -200, behavior: 'smooth' }));
    }
    if (right && !(right as any).__bound) {
      (right as any).__bound = true;
      right.addEventListener('click', () => menu.scrollBy({ left: 200, behavior: 'smooth' }));
    }
  }

  private disableHorizontalScroll(): void {
    const menu = document.querySelector('.main-menu') as HTMLElement | null;
    if (!menu) return;

    const handler = (menu as any).__wheelHandler;
    if (handler) {
      menu.removeEventListener('wheel', handler, { passive: false } as any);
      (menu as any).__wheelHandler = null;
      (menu as any).__hWheel = false;
    }

    menu.scrollLeft = 0;
    menu.style.marginLeft = '';
    menu.style.marginRight = '';
  }

  private setupMenuToggle(): void {
    const items = document.querySelectorAll<HTMLAnchorElement>('.slide.has-sub > a');

    items.forEach(a => {
      if ((a as any).__menuBound) return;
      (a as any).__menuBound = true;

      a.addEventListener('click', (e) => {
        e.preventDefault();
        const html = document.documentElement;
        const navStyle = html.getAttribute('data-nav-style');
        const isHorizontal = html.getAttribute('data-nav-layout') === 'horizontal';

        if ((navStyle === 'menu-hover' || navStyle === 'icon-hover') &&
            window.innerWidth >= 992 && !isHorizontal) return;

        const parentLi = a.closest('li.slide.has-sub') as HTMLElement;
        const key = parentLi?.getAttribute('data-slide-key');

        const submenu = a.nextElementSibling as HTMLElement | null;
        if (!submenu) return;

        const parentUl = a.closest('ul');
        parentUl?.querySelectorAll<HTMLElement>(':scope > .slide.has-sub.open > a')
          .forEach(el => {
            const sib = el.nextElementSibling as HTMLElement | null;
            if (sib && sib !== submenu) this.slideUp(sib);
          });

        if (window.getComputedStyle(submenu).display === 'none') {
          this.slideDown(submenu);
          this.openSlide = key ?? null;
        } else {
          this.slideUp(submenu);
          this.openSlide = null;
        }
      });
    });
  }

  private slideDown(el: HTMLElement, duration = 300): void {
    el.parentElement?.classList.add('open');
    el.style.removeProperty('display');
    let display = window.getComputedStyle(el).display;
    if (display === 'none') display = 'block';
    el.style.display = display;
    const height = el.offsetHeight;
    el.style.overflow = 'hidden';
    el.style.height = '0';
    el.offsetHeight; // reflow
    el.style.transition = `height ${duration}ms ease`;
    el.style.height = `${height}px`;
    setTimeout(() => {
      el.style.removeProperty('height');
      el.style.removeProperty('overflow');
      el.style.removeProperty('transition');
    }, duration);
  }

  private slideUp(el: HTMLElement, duration = 300): void {
    el.parentElement?.classList.remove('open');
    el.style.height = `${el.offsetHeight}px`;
    el.offsetHeight; // reflow
    el.style.transition = `height ${duration}ms ease`;
    el.style.overflow = 'hidden';
    el.style.height = '0';
    setTimeout(() => {
      el.style.display = 'none';
      el.style.removeProperty('height');
      el.style.removeProperty('overflow');
      el.style.removeProperty('transition');
    }, duration);
  }

}