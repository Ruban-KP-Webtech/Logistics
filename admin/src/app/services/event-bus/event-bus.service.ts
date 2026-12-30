import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';

@Injectable({
  providedIn: 'root'
})

  export class EventBusService {
    private profileUpdatedSource = new Subject<void>();
    profileUpdated$ = this.profileUpdatedSource.asObservable();
  
    triggerProfileUpdate() {
      this.profileUpdatedSource.next();
    }
  }
