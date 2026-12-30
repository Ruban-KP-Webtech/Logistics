import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService } from '../../services/api/api.service';
@Component({
  selector: 'app-reset-password',
  standalone: true,
  imports: [RouterLink , ReactiveFormsModule],
  templateUrl: './reset-password.component.html',
  styleUrl: './reset-password.component.scss'
})
export class ResetPasswordComponent {


  public resetPasswordForm : any ;
  public token : any ;


  constructor(private route: ActivatedRoute, private api: ApiService, private router: Router) {}


  ngOnInit(): void {
    this.route.queryParams.subscribe(params => {
      this.token = params['token'];
      console.log('Reset token:', this.token);
      // Now you can use the token for your reset password logic
    });

    this.resetPasswordForm = new FormGroup({
      newpassword: new FormControl(''),
      confirmpassword: new FormControl('')
    });
  }


  // Custom password strength validator
  passwordStrengthValidator(control: FormControl) {
    const strongPassword = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
    if (!strongPassword.test(control.value)) {
      return { weakPassword: true };
    }
    return null;
  }



  onSubmit() {
  const newPassword = this.resetPasswordForm.value.newpassword;
  const confirmPassword = this.resetPasswordForm.value.confirmpassword;

  // strength
  const strongPassword = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
  if (!strongPassword.test(newPassword)) {
    this.api.solidErrorMessage('Password is too weak.');
    return;
  }

  // match
  if (newPassword !== confirmPassword) {
    this.api.solidErrorMessage('Passwords do not match.');
    return;
  }

  if (!this.token) {
    this.api.solidErrorMessage('Invalid or missing token.');
    return;
  }

  const payload = {
    token: this.token,     // ✅ must send
    password: newPassword  // ✅ backend expects "password"
  };

  this.api.postAuth('password/reset', payload).subscribe(
    (response: any) => {
      if (response.status === 1) {
        this.api.solidSuccessMessage(response.message);
        setTimeout(() => this.router.navigate(['/login']), 1000);
      } else {
        this.api.solidErrorMessage(response.message);
      }
    },
    () => this.api.solidErrorMessage('Error resetting password.')
  );
}


  // onSubmit() {
  //   const newPassword = this.resetPasswordForm.value.newpassword;
  //   const confirmPassword = this.resetPasswordForm.value.confirmpassword;
  
  //   // Manually call password strength validator
  //   const passwordStrengthError = this.passwordStrengthValidator(new FormControl(newPassword));
  //   if (passwordStrengthError) {
  //     this.api.solidErrorMessage('Password is too weak. It must contain at least 8 characters, including uppercase, lowercase, number, and special character.');
  //     return;
  //   }
  
  //   // Ensure passwords match
  //   if (newPassword !== confirmPassword) {
  //     this.api.solidErrorMessage('Passwords do not match.');
  //     return;
  //   }
  
  //   // Check if token is valid
  //   if (!this.token) {
  //     this.api.solidErrorMessage('Invalid or missing token.');
  //     return;
  //   }
  
  //   // Check if the resetPasswordForm is valid
  //   if (this.resetPasswordForm.valid) {
  //     // Call the API to reset the password
  //     this.api.resetPassword('auth/password/reset', this.resetPasswordForm.value, this.token).subscribe(
  //       (response: any) => {
  //         console.log(response);
  //         if (response.status === 1) {
  //           this.api.solidSuccessMessage(response.message);
  //           setTimeout(() => {
  //             this.router.navigate(['/login']);
  //           }, 1000);
  //         }
  //         if (response.status === 0) {
  //           this.api.solidErrorMessage(response.message);
  //         }
  //       },
  //       error => {
  //         this.api.solidErrorMessage('Error resetting password.');
  //       }
  //     );
  //   } else {
  //     console.error('Invalid form');
  //     this.api.solidErrorMessage('Please fill in the form correctly.');
  //   }
  // }
  
  

}
