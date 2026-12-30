import { AfterViewInit, Component, Inject, PLATFORM_ID } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { StorageService } from '../../services/storage/storage.service';
import { ApiService } from '../../services/api/api.service';
import { EventBusService } from '../../services/event-bus/event-bus.service';
import { filter , interval, Subject} from 'rxjs';
import { switchMap, takeUntil } from 'rxjs/operators';
import { NotificationCountService } from '../../services/notification-count/notification-count.service';
import { NotificationService, AppNotification, NOTIFICATION_STYLE } from '../../services/notification/notification.service';
import { PageTabsComponent } from '../../components/page-tabs/page-tabs.component';
declare var $: any;


@Component({
  selector: 'app-header',
  standalone: true,
  imports: [CommonModule, RouterLink, PageTabsComponent],
  templateUrl: './header.component.html',
  styleUrl: './header.component.scss'
})
export class HeaderComponent implements AfterViewInit  {

  isMenuToggled = true;
  userDetails: any = {};
  user: any = {};
    unreadCount = 0;
  notifications: AppNotification[] = [];
  readonly ntStyle = NOTIFICATION_STYLE;
  avatarFailed = false;
  private destroy$ = new Subject<void>();


  constructor(@Inject(PLATFORM_ID) private platformId: Object, 
   private router : Router, private storage: StorageService, 
   private api : ApiService, private eventBus: EventBusService,
   private notificationService: NotificationService,
   private notificationCountService: NotificationCountService) {
    this.userDetails = this.storage.getUserDetails() ? this.storage.getUserDetails() : {};

  }

  ngOnInit(): void {
    this.eventBus.profileUpdated$.subscribe(() => {
      this.loadUserDetails(); // <-- Replace with the actual function to refresh header data
    });

    this.loadUserDetails();
    this.loadCount();

    // bell: refresh every minute
    interval(60000)
      .pipe(takeUntil(this.destroy$), switchMap(() => this.notificationService.latest(this.userDetails?.id)))
      .subscribe({ next: (d) => this.setNotifications(d), error: () => {} });
  }

  loadCount() {
    this.notificationService.latest(this.userDetails?.id).subscribe({ next: (d) => this.setNotifications(d), error: () => {} });
  }

  private setNotifications(d: { items: AppNotification[]; unread: number }) {
    this.notifications = d?.items || [];
    this.unreadCount = d?.unread || 0;
    this.notificationCountService.setCount(this.unreadCount);   // sidebar badge
  }

  /** "Mark all read": remembers now as this user's last-seen time */
  markAllNotificationsRead() {
    this.notificationService.markSeen(this.userDetails?.id);
    this.notifications = this.notifications.map(n => ({ ...n, unread: false }));
    this.unreadCount = 0;
    this.notificationCountService.setCount(0);
  }
  /** kept for older callers */
  openNotifications() { this.markAllNotificationsRead(); }

  openNotification(n: AppNotification) {
    n.unread = false;
    this.unreadCount = this.notifications.filter(x => x.unread).length;
    this.notificationCountService.setCount(this.unreadCount);
    this.router.navigate([n.link || '/home'], n.query ? { queryParams: n.query } : {});
  }

  /** "5 min ago", "3 h ago", "2 d ago" */
  ago(at: string): string {
    const s = Math.max(0, (Date.now() - new Date(at).getTime()) / 1000);
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.floor(s / 60)} min ago`;
    if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
    return `${Math.floor(s / 86400)} d ago`;
  }

  /** photo URL, or '' to show initials instead */
  get avatarUrl(): string {
    const u = this.userDetails || {};
    return u.image && !this.avatarFailed ? `${u.path || ''}${u.image}` : '';
  }
  get initials(): string {
    const u = this.userDetails || {};
    return `${(u.firstname || '').charAt(0)}${(u.lastname || '').charAt(0)}`.toUpperCase() || 'U';
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }


  loadUserDetails(){
    this.userDetails = this.storage.getUserDetails() || {};
    this.avatarFailed = false;
  }



  confirmLogout(){
  $('#logoutModal').modal('show');
  }

  cancelLogout(){
    $('#logoutModal').modal('hide'); // Close the modal without performing any action
  }


  logout(){
    $('#logoutModal').modal('hide'); // Close the modal without performing any action
    localStorage.removeItem('token');
    localStorage.removeItem('is_admin');
    this.router.navigate(['/login']); // Redirect to login  
  }

  ngAfterViewInit() {
    if (isPlatformBrowser(this.platformId)) {



      const menuToggleBtn = document.getElementById('menuToggleBtn');
    const htmlTag = document.documentElement;
    const overlay = document.getElementById('responsive-overlay');

    const closeMenu = () => {
      htmlTag.setAttribute('data-toggled', 'close');
      this.isMenuToggled = true;
      if (overlay) {
        overlay.classList.remove('active');
      }
    };

    if (menuToggleBtn) {
      menuToggleBtn.addEventListener('click', (event) => {
        event.stopPropagation(); // Prevent click from bubbling to document

        const isMobile = window.innerWidth < 992;

        if (htmlTag.getAttribute('data-toggled') === 'icon-overlay-close') {
          closeMenu();
        } else {
          htmlTag.setAttribute('data-toggled', 'icon-overlay-close');
          this.isMenuToggled = false;
          if (isMobile && overlay) {
            overlay.classList.add('active');
          }
        }
      });

      // Close on outside click for mobile
      document.addEventListener('click', (event: any) => {
        const isMobile = window.innerWidth < 992;
        const clickedInsideMenu = menuToggleBtn.contains(event.target);

        if (
          isMobile &&
          htmlTag.getAttribute('data-toggled') === 'icon-overlay-close' &&
          !clickedInsideMenu
        ) {
          closeMenu();
        }
      });
    }


      const ThemeSwitcher = document.getElementById('themeSwitcher');

      if(ThemeSwitcher){
        ThemeSwitcher.addEventListener('click', () => {
          if (htmlTag.getAttribute('data-theme-mode') === 'dark' && (htmlTag.getAttribute('data-header-styles') === 'dark') && (htmlTag.getAttribute('data-menu-styles') === 'dark')) {

            htmlTag.setAttribute('data-theme-mode', 'light');
            htmlTag.setAttribute('data-menu-styles', 'light');
            htmlTag.setAttribute('data-header-styles', 'light');
          } else {
            htmlTag.setAttribute('data-theme-mode', 'dark');
            htmlTag.setAttribute('data-menu-styles', 'dark');
            htmlTag.setAttribute('data-header-styles', 'dark');
          }
        });
      }

    }
  }


  openFullscreen() {
    let elem = document.documentElement;
    let open = document.querySelector(".full-screen-open");
    let close = document.querySelector(".full-screen-close");
  
    if (
      !(document as any).fullscreenElement &&
      !(document as any).webkitFullscreenElement &&
      !(document as any).msFullscreenElement // Cast document to 'any'
    ) {
      if (elem.requestFullscreen) {
        elem.requestFullscreen();
      } else if ((elem as any).webkitRequestFullscreen) {  // Cast elem to 'any'
        /* Safari */
        (elem as any).webkitRequestFullscreen();
      } else if ((elem as any).msRequestFullscreen) {  // Cast elem to 'any'
        /* IE11 */
        (elem as any).msRequestFullscreen();
      }
      close?.classList.add("d-block");
      close?.classList.remove("d-none");
      open?.classList.add("d-none");
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen();
      } else if ((document as any).webkitExitFullscreen) {  // Cast document to 'any'
        /* Safari */
        (document as any).webkitExitFullscreen();
      } else if ((document as any).msExitFullscreen) {  // Cast document to 'any'
        /* IE11 */
        (document as any).msExitFullscreen();
      }
      close?.classList.remove("d-block");
      open?.classList.remove("d-none");
      close?.classList.add("d-none");
      open?.classList.add("d-block");
    }
  }
  
  
}