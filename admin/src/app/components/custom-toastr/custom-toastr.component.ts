import { Component, OnInit } from '@angular/core';
declare const bootstrap: any;

@Component({
  selector: 'app-custom-toastr',
  standalone: true,
  imports: [],
  templateUrl: './custom-toastr.component.html',
  styleUrl: './custom-toastr.component.scss'
})
export class CustomToastrComponent {

 

  showToast(type: 'primary' | 'secondary' | 'warning' | 'info' | 'success' | 'danger' | 'solid-danger' | 'solid-success' , message: string) {
    const toastId = `${type}Toast`;
    const messageId = `${type}Message`;

    const toastEl = document.getElementById(toastId);
    const messageEl = document.getElementById(messageId);

    if (toastEl && messageEl) {
      messageEl.textContent = message;
      const toast = new bootstrap.Toast(toastEl, { delay: 15000 }); 
      toast.show();
    }
  }
}
