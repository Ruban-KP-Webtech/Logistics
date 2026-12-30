import { Injectable } from '@angular/core';
import { CanActivate, ActivatedRouteSnapshot, RouterStateSnapshot, Router } from '@angular/router';
import { StorageService } from '../storage/storage.service';

@Injectable({ providedIn: 'root' })
export class AuthGuardService implements CanActivate {

  constructor(private router: Router, private storage: StorageService) {}


  canActivate(route: ActivatedRouteSnapshot, state: RouterStateSnapshot): boolean {
  const token = this.storage.getToken();
  const user = this.storage.getUserDetails();

  if (!token || !user) {
    this.router.navigate(['/login']);
    return false;
  }

  // ✅ Pages every logged-in user can access (no permission needed)
  const ALWAYS_ALLOWED = ['home', 'dashboard', 'profile'];

  const moduleName = route.data?.['module'] as string;
  if (!moduleName || ALWAYS_ALLOWED.includes(moduleName)) return true;

  // ✅ MAIN ADMIN full access
  const isMainAdmin = Number(user?.is_admin ?? 0) === 1;
  if (isMainAdmin) return true;

  // ✅ SUB ADMIN permissions check
  let perms: any = user?.permissions || user?.permission || {};
  if (typeof perms === 'string') {
    try { perms = JSON.parse(perms); } catch { perms = {}; }
  }

  if (perms?.[moduleName] === true) return true;

  this.router.navigate(['/404-error-page']);
  return false;
}




}
