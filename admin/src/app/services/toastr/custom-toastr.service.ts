// toast.service.ts
import { Injectable } from '@angular/core';

declare const bootstrap: any;

@Injectable({
  providedIn: 'root'
})
export class CustomToastService {

  showToast(type: 'primary' | 'secondary' | 'warning' | 'info' | 'success' | 'danger' | 'solid-danger' | 'solid-success', message: string) {
    const toastId = `${type}Toast`;
    const messageId = `${type}Message`;

    const toastEl = document.getElementById(toastId);
    const messageEl = document.getElementById(messageId);

    if (toastEl && messageEl) {
      messageEl.textContent = message;
      const toast = new bootstrap.Toast(toastEl, { delay: 3000 });
      toast.show();
    }
  }
}
