// notification.service.ts — header bell
//   The list is built by the backend from the data itself (notifications/latest): new leads, enquiries,
//   quotations, bookings, finalised / draft bills and follow-ups that are due.
//   "Read" = the time this user last opened the bell, kept in this browser.
import { Injectable } from '@angular/core';
import { Observable, map, of } from 'rxjs';
import { ApiService } from '../api/api.service';

export interface AppNotification {
  type: string; title: string; message: string; at: string; link: string; query?: any; unread: boolean;
}

/** icon + colour per notification type (classes are in header.component.scss) */
export const NOTIFICATION_STYLE: Record<string, { icon: string; cls: string } | undefined> = {
  lead:      { icon: 'ri-user-add-line',        cls: 'nt-lead' },
  enquiry:   { icon: 'ri-question-answer-line', cls: 'nt-enquiry' },
  quotation: { icon: 'ri-file-list-3-line',     cls: 'nt-quotation' },
  booking:   { icon: 'ri-ship-2-line',          cls: 'nt-booking' },
  cancel:    { icon: 'ri-close-circle-line',    cls: 'nt-cancel' },
  bill:      { icon: 'ri-bill-line',            cls: 'nt-bill' },
  draft:     { icon: 'ri-draft-line',           cls: 'nt-draft' },
  followup:  { icon: 'ri-calendar-todo-line',   cls: 'nt-followup' },
  overdue:   { icon: 'ri-alarm-warning-line',   cls: 'nt-overdue' },
};

@Injectable({ providedIn: 'root' })
export class NotificationService {
  constructor(private api: ApiService) {}

  private key(userId: any) { return `ntSeen_${userId || 'me'}`; }
  lastSeen(userId: any): string {
    try { return localStorage.getItem(this.key(userId)) || ''; } catch { return ''; }
  }
  markSeen(userId: any) {
    try { localStorage.setItem(this.key(userId), new Date().toISOString()); } catch {}
  }

  latest(userId: any): Observable<{ items: AppNotification[]; unread: number }> {
    return (this.api.post('notifications/latest', { since: this.lastSeen(userId) }) as Observable<any>)
      .pipe(map((r: any) => r?.data || { items: [], unread: 0 }));
  }

  // older names (kept so any other caller still compiles)
  getUnreadCount(userId?: any): Observable<{ status: number; unreadCount: number }> {
    return this.latest(userId).pipe(map(d => ({ status: 1, unreadCount: d.unread })));
  }
  markAllRead(userId?: any): Observable<{ status: number; message: string }> {
    this.markSeen(userId);
    return of({ status: 1, message: 'Marked read' });
  }
}
