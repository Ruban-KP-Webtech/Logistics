import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class NotificationCountService {

  constructor() { }

    private unreadCountSubject = new BehaviorSubject<number>(0);
  unreadCount$ = this.unreadCountSubject.asObservable();

  setCount(count: number) {
    this.unreadCountSubject.next(count);
  }

  getCount(): number {
    return this.unreadCountSubject.value;
  }
  
}
