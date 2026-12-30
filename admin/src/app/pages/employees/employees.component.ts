import { Component, ElementRef, ViewChild } from '@angular/core';
import { FormGroup, FormControl, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService } from '../../services/api/api.service';
import { CommonModule } from '@angular/common';
import { NgxPaginationModule } from 'ngx-pagination';
import { Router } from '@angular/router';
import { StorageService } from '../../services/storage/storage.service';
declare var $: any;
import Tagify from '@yaireo/tagify';

@Component({
  selector: 'app-employees',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule, NgxPaginationModule],
  templateUrl: './employees.component.html',
  styleUrl: './employees.component.scss'
})
export class EmployeesComponent {


    @ViewChild('pageTagifyInput', { static: true })
  pageTagifyInput!: ElementRef<HTMLInputElement>;

  tagify!: Tagify;

  public config: any = {};
  public user: any = {};
  public limit: any = 10;
  public offset: any = 0;
  public pData: any = [];   // table
  public total: any = '';
  public issuedate: any = '';

  public isDropdownOpen = false;
  resetPass = false;

  public isLoading: boolean = false;
  deleteId: any;

  // ✅ permissions
  allRoutes: string[] = [];
  selectedRoutes: string[] = [];

  selectedSign: any;

  constructor(private api: ApiService, private storage: StorageService, private router: Router) {}

  startLoading() { this.isLoading = true; }
  stopLoading() { this.isLoading = false; }

  ngOnInit(): void {

    this.user = new FormGroup({
      id: new FormControl(''),

      code: new FormControl('', Validators.required),
      firstname: new FormControl('', Validators.required),
      lastname: new FormControl('', Validators.required),
      phone: new FormControl('', Validators.required),
      role: new FormControl('', Validators.required),
      image: new FormControl(''),

      email: new FormControl('', Validators.required),
      password: new FormControl(''),
      confirmpassword: new FormControl(''),

      status: new FormControl(1),

      // ✅ permission json string
      permissions: new FormControl(''),

      // ✅ main admin/sub user flag in employee table
      // main admin = 1, sub user = 0
      is_admin: new FormControl(0),
    });

    this.total = 0;

    this.config = {
      itemsPerPage: 10,
      limit: 10,
      currentPage: 1,
      totalItems: 100,
      status: 'null',
      name: '',
      offset: 0
    };

    // ✅ load routes for permissions dropdown
    this.getAllRoutes();
    this.initTagify();

    setTimeout(() => {
      this.loadData(true);
    }, 200);
  }

  loadData(load: boolean) {
    this.config.limit = +this.config.limit;
    this.limit = +this.config.limit;

    if (this.config.status == 'null') this.config.status = null;

    if (load) this.startLoading();

    // ✅ USE YOUR EMPLOYEE LIST API HERE
    // If your endpoint is still "users", keep it.
    // If employee list endpoint is "employee/list", change here.
    this.api.post('employee/list', this.config).subscribe((response: any) => {

      this.config.totalItems = response.count || 0;
      this.pData = response.data || [];

      this.stopLoading();
      console.log("this.pdata =", this.pData);

    }, (err: any) => {
      this.stopLoading();
      this.api.exceptionHandling(err);
    });
  }


  editEmp(user: any) {
  this.user.patchValue(user);
  this.selectedSign = user.path + user.image;

  let perms = user.permissions;

  if (typeof perms === 'string') {
    try { perms = JSON.parse(perms); } catch { perms = {}; }
  }

  const routes = Object.keys(perms).filter(k => perms[k]);

  $('#modaldemo').modal('show');

  // 🔥 WAIT until modal + tagify fully ready
  setTimeout(() => {
    this.tagify.removeAllTags();
    this.tagify.addTags(routes);

    this.selectedRoutes = routes;

    this.user.get('permissions')?.setValue(JSON.stringify(perms));
  }, 200);
}


  openEmp() {
    this.user.reset();

    this.selectedRoutes = [];
    this.selectedSign = '';
    this.resetPass = false;

    this.user.patchValue({
      status: 1,
      is_admin: 0,
      permissions: ''

    });

    // this.syncPermissions();

      // 🔹 Clear Tagify tags safely
  setTimeout(() => {
    if (this.tagify) {
      this.tagify.removeAllTags();
    }
  }, 0);

    $('#modaldemo').modal('show');
  }

  closemodal() {
    this.selectedRoutes = [];
    this.selectedSign = '';
    this.isDropdownOpen = false;
    $('#modaldemo').modal('hide');
  }

  deleteEmp(id: any) {
    this.deleteId = id;
    $('#modaldemo1').modal('show');
  }

  cancelDelete() {
    $('#modaldemo1').modal('hide');
    this.deleteId = null;
  }

  confirmDelete() {
    if (!this.deleteId) return;

    let url = 'employee/delete/';

    this.api.delete(url, this.deleteId).subscribe(
      (response: any) => {
        setTimeout(() => {
          $('#modaldemo1').modal('hide');
          this.api.successMessage('Deleted successfully!');
          this.loadData(false);
        }, 500);
      },
      (error: any) => {
        this.api.solidErrorMessage(error?.error?.message || "Delete failed");
        this.api.exceptionHandling(error);
      }
    );

    this.deleteId = null;
  }

  search() {
    this.loadData(false);
  }

  upsert() {

    let url = 'employee/create';
    let isUpdate = false;

    if (this.user.value.id) {
      url = 'employee/update';
      isUpdate = true;
    }

    // ✅ validations
    const controls = this.user.controls;

    if (controls.firstname.invalid) { this.api.solidErrorMessage("First Name is required"); return; }
    if (controls.lastname.invalid) { this.api.solidErrorMessage("Last Name is required"); return; }
    if (controls.email.invalid) { this.api.solidErrorMessage("Email is required"); return; }
    if (controls.role.invalid) { this.api.solidErrorMessage("Role is required"); return; }


    // ✅ password validate only on create
    if (!isUpdate) {
      if (!this.user.value.password) { this.api.solidErrorMessage("Password is required"); return; }
      if (!this.user.value.confirmpassword) { this.api.solidErrorMessage("Confirm Password is required"); return; }
      if (this.user.value.password !== this.user.value.confirmpassword) {
        this.api.solidErrorMessage("Passwords don't match!");
        return;
      }
    }


    console.log("this.user.value =", this.user.value);
    

    // // ✅ permissions required if NOT main admin
    // const isMainAdmin = Number(this.user.value.is_admin ?? 0) === 1;
    // if (!isMainAdmin && this.selectedRoutes.length === 0) {
    //   this.api.solidErrorMessage("Select at least one allowed page");
    //   return;
    // }

    this.syncPermissions();

    this.startLoading();

    let _form = new FormData();

    // Append all values
    Object.keys(this.user.value).forEach((key) => {
      if (this.user.value[key] !== null && this.user.value[key] !== undefined) {
        _form.append(key, this.user.value[key]);
      }
    });

    console.log("Form Data before API call:");
    (_form as any).forEach((value: any, key: string) => {
      console.log(key, value);
    });

    this.api.post(url, _form).subscribe(
      (response: any) => {

        console.log("upsert user =", response);
        
        this.stopLoading();
        this.loadData(false);
        this.user.reset();
        this.selectedRoutes = [];

        const profileInput = document.getElementById('profilePhoto') as HTMLInputElement;
        if (profileInput) profileInput.value = '';

        $('#modaldemo').modal('hide');

        this.api.successMessage(isUpdate ? 'Updated Successfully..!' : 'Created Successfully..!');
      },
      (error: any) => {
        this.stopLoading();
        console.error("API Error:", error);
        this.api.solidErrorMessage(error?.error?.message || "Something went wrong");
      }
    );
  }

  getPages(): number[] {
    const totalPages = this.getTotalPages();
    const pages: number[] = [];
    for (let i = 1; i <= totalPages; i++) pages.push(i);
    return pages;
  }

  getTotalPages(): number {
    return Math.ceil(this.config.totalItems / this.limit);
  }

  pageChanged(page: number): void {
    if (page < 1 || page > this.getTotalPages()) return;
    this.startLoading();
    this.config.currentPage = page;
    this.config.offset = this.config.limit * (this.config.currentPage - 1);
    this.loadData(true);
    window.scroll(0, 0);
  }

  onImageChange(event: any, fieldName: string) {
    if (event.target.files.length > 0) {
      const file = event.target.files;
      this.user.patchValue({
        [fieldName]: file[0]
      });
    }
  }

  // ✅ ROUTE/PERMISSIONS
  getAllRoutes(): void {
    const routes: any = this.router.config;

    this.allRoutes = routes
      .filter((route: any) =>
        route.path &&
        !route.path.includes('login') &&
        !route.path.includes('reset-password') &&
        !route.path.includes('forget-password') &&
        !route.path.includes('**') &&
        route.path !== ''
      )
      .map((route: any) => route.path || '');

        setTimeout(() => this.initTagify(), 0);


    console.log('Available routes:', this.allRoutes);
  }

  getPageName(route: string): string {
    const routeMap: { [key: string]: string } = {
      'home': 'Home Page',
      'dashboard': 'Dashboard',
      'brands': 'Brands',
      'top-categories': 'Top Categories',
      'sub-categories': 'Sub Categories',
      'sub-sub-categories': 'Sub-Sub Categories',
      'products': 'Products',
      'orders': 'Orders',
      'cart': 'Cart',
      'coupons': 'Coupons',
      'customers': 'Customers',
      'employees': 'Employees'
    };

    return routeMap[route] || route;
  }

  toggleDropdown() {
    this.isDropdownOpen = !this.isDropdownOpen;
  }

  isRouteSelected(route: string): boolean {
    return this.selectedRoutes.includes(route);
  }

  toggleRouteSelection(route: string) {
    if (this.isRouteSelected(route)) {
      this.selectedRoutes = this.selectedRoutes.filter((r: any) => r !== route);
    } else {
      this.selectedRoutes.push(route);
    }
    this.updatePermissionControl();
  }

  removeSelectedRoute(event: Event, route: string) {
    event.stopPropagation();
    this.selectedRoutes = this.selectedRoutes.filter((r: any) => r !== route);
    this.updatePermissionControl();
  }

  updatePermissionControl() {
    const permissionObject: { [key: string]: boolean } = {};
    this.selectedRoutes.forEach((route: any) => {
      permissionObject[route] = true;
    });

    this.user.get('permissions')?.setValue(JSON.stringify(permissionObject));
  }


      initTagify() {
          if (this.tagify) {
    this.tagify.destroy();
  }

      const whitelist = this.allRoutes.map(r => ({ value: r })); // ✅ suggestions

      this.tagify = new Tagify(this.pageTagifyInput.nativeElement, {
        whitelist,
        enforceWhitelist: true, // ✅ only allow from whitelist (pages only)

        maxTags: 10,

        dropdown: {
          maxItems: 20,
          classname: "tags-look", // ✅ same as your code
          enabled: 0,             // ✅ show suggestions on focus
          closeOnSelect: false
        }
      });

      // ✅ sync to formControl permission json
      this.tagify.on('add', () => this.syncPermissions());
      this.tagify.on('remove', () => this.syncPermissions());
    }

// syncPermissions() {
//   const selected = (this.tagify.value || []).map((x: any) => x.value);

//   this.selectedRoutes = [...selected];

//   const obj: Record<string, boolean> = {};
//   selected.forEach(r => obj[r] = true);

//   this.user.get('permissions')?.setValue(JSON.stringify(obj));
// }


syncPermissions() {
  const selected = (this.tagify.value || []).map((x: any) => x.value);

  this.selectedRoutes = [...selected];

  const obj: Record<string, boolean> = {};
  selected.forEach(r => obj[r] = true);

  this.user.get('permissions')?.setValue(JSON.stringify(obj));
}



    // ✅ when edit employee: call this to prefill tagify
    patchPermission(permission: any) {
      let p: any = permission || {};
      if (typeof p === 'string') {
        try { p = JSON.parse(p); } catch { p = {}; }
      }

      const routes = Object.keys(p).filter(k => p[k] === true);

      this.tagify.removeAllTags();
      this.tagify.addTags(routes);
      this.user.get('permissions')?.setValue(JSON.stringify(p));

      console.log("this.user.value.permission =", this.user.value.permissions);
      
    }
  }


