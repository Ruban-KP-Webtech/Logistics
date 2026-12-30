import { Component, OnInit } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ApiService } from '../../services/api/api.service';
import { StorageService } from '../../services/storage/storage.service';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';

@Component({
  selector: 'app-forget-password',
  standalone: true,
  imports: [RouterLink, ReactiveFormsModule],
  templateUrl: './forget-password.component.html',
  styleUrl: './forget-password.component.scss'
})
export class ForgetPasswordComponent {


  public forgetPasswordForm : any ;


  constructor(private api: ApiService, private router: Router, private storage: StorageService) {}

  ngOnInit(): void {

  this.forgetPasswordForm = new FormGroup({
    email: new FormControl('', [Validators.required, Validators.email])
  });

}

onSubmit() {
  if (this.forgetPasswordForm.valid) {

    // Send the email to the API for password reset
    this.api.postAuth('password/forgot', this.forgetPasswordForm.value).subscribe(
      (response) => {

        console.log("forget res=", response);
        
        // Password reset email sent successfully
        this.api.solidSuccessMessage('Password reset email sent. Check your email for further instructions.')

        setTimeout(() => {
          this.router.navigate(['/login']); // Redirect to the login page
        }, 1000);
      },
      (error) => {
        // Handle error
        console.error('Error sending password reset email:', error);

        this.api.solidErrorMessage(error.error.message);
      }
    );
  } else {
    // Handle invalid form
    console.error('Invalid form');
    this.api.solidErrorMessage('Please fill in the email field correctly.');
  }
}


}
