import { Component } from '@angular/core';
import { ReactiveFormsModule, UntypedFormControl, UntypedFormGroup, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ApiService } from '../../services/api/api.service';
import { StorageService } from '../../services/storage/storage.service';

@Component({
  selector: 'app-login-page',
  standalone: true,
  imports: [RouterLink, ReactiveFormsModule],
  templateUrl: './login-page.component.html',
  styleUrl: './login-page.component.scss'
})
export class LoginPageComponent {

  constructor (private api : ApiService, private router: Router, private storage: StorageService) {}

  myFormGroup: any;


  ngOnInit(): void {

    

    if(this.storage.getToken()){
      this.router.navigateByUrl('/home');
    }


    this.myFormGroup = new UntypedFormGroup({
      email: new UntypedFormControl('', Validators.required),
      password: new UntypedFormControl('', Validators.required)
    })
    
  }
  
login() {
  this.api.postAuth('login-admin', this.myFormGroup.value).subscribe(
    (response: any) => {
      this.api.successMessage("Login Successfully");
      this.myFormGroup.reset();

      this.storage.setToken(response.token);

      const user = response.user || response; // ✅ handle both shapes

      const loginType = response.loginType || user?.loginType;
      const isAdmin = Number(user?.is_admin ?? 0);

      let accountType: 'MAIN_ADMIN' | 'SUB_ADMIN' = 'SUB_ADMIN';

     if (loginType === 'EMPLOYEE' && isAdmin === 1) {
        accountType = 'MAIN_ADMIN';
      } 
      
      else if (loginType === 'EMPLOYEE' && isAdmin === 0) {
        accountType = 'SUB_ADMIN';
      } 

      this.storage.setAccountType(accountType);
      this.storage.setIsAdmin(isAdmin);
      this.storage.setUserDetails(user);

      // ✅ Redirect
      if (accountType === 'SUB_ADMIN') {
        this.router.navigateByUrl('/leads');
        return;
      }

      if (accountType === 'MAIN_ADMIN') {
        this.router.navigateByUrl('/home');
        return;
      }

      // ✅ SUB_ADMIN: go to first allowed permission page
      const firstRoute = this.getFirstAllowedRoute(user?.permissions);
      this.router.navigateByUrl(firstRoute ? `/${firstRoute}` : '/home');

      console.log("response =", response);
      console.log("accountType =", accountType);
      console.log("isAdmin =", isAdmin);
    },
    (error: any) => {
      console.log("login err =", error);
      
      if (error.status == 401) {
        this.api.solidErrorMessage("Unauthorized, Invalid Credentials");
      }
    }
  );
}

// ✅ helper
private getFirstAllowedRoute(permissions: any): string | null {
  let p: any = permissions || {};

  // if DB stored string, parse it
  if (typeof p === 'string') {
    try { p = JSON.parse(p); } catch { p = {}; }
  }

  // your preferred order (important)
  const order = [
    'dashboard',
    'home',
    'brands',
    'top-categories',
    'sub-categories',
    'sub-sub-categories',
    'products',
    'orders',
    'customers',
    'employees',
    'coupons',
    'cart'
  ];

  // 1) pick first allowed based on order
  for (const r of order) {
    if (p[r] === true) return r;
  }

  // 2) fallback: first true key
  const first = Object.keys(p).find(k => p[k] === true);
  return first || null;
}
 

}
