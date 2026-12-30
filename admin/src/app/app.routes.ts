import { Routes } from '@angular/router';
import { LoginPageComponent } from './(auth)/login-page/login-page.component';
import { ForgetPasswordComponent } from './(auth)/forget-password/forget-password.component';
import { PageNotFoundComponent } from './(auth)/page-not-found/page-not-found.component';
import { AuthGuardService } from './services/auth/auth-guard.service';
import { ResetPasswordComponent } from './(auth)/reset-password/reset-password.component';

import { HomePageComponent } from './pages/home-page/home-page.component';
import { AccountsComponent } from './pages/accounts/accounts.component';
import { ActivityLogsComponent } from './pages/activity-logs/activity-logs.component';
import { AdministratorComponent } from './pages/administrator/administrator.component';
import { EmployeesComponent } from './pages/employees/employees.component';
import { ExpAirwayBillComponent } from './pages/export-module/exp-airway-bill/exp-airway-bill.component';
import { ExpBillLandingComponent } from './pages/export-module/exp-bill-landing/exp-bill-landing.component';
import { ExpBillingComponent } from './pages/export-module/exp-billing/exp-billing.component';
import { ExpShippingBillComponent } from './pages/export-module/exp-shipping-bill/exp-shipping-bill.component';
import { ExportComponent } from './pages/export-module/export/export.component';
import { ImportComponent } from './pages/import-module/import/import.component';
import { RecycleBinComponent } from './pages/recycle-bin/recycle-bin.component';
import { BuyRateMasterComponent } from './pages/sales-module/buy-rate-master/buy-rate-master.component';
import { EnquiryComponent } from './pages/sales-module/enquiry/enquiry.component';
import { LeadsComponent } from './pages/sales-module/leads/leads.component';
import { QuotationComponent } from './pages/sales-module/quotation/quotation.component';
import { ImpBillEntryComponent } from './pages/import-module/imp-bill-entry/imp-bill-entry.component';
import { ExpContractComponent } from './pages/export-module/exp-contract/exp-contract.component';
import { OldExportComponent } from './pages/export-module/old-export/old-export.component';
import { CompanyMasterComponent } from './pages/company-master/company-master.component';
import { MasterCrudComponent } from './pages/masters/master-crud/master-crud.component';
import { CustomReportComponent } from './pages/masters/custom-report/custom-report.component';


//  coupon page as notification page 
//  brand page as sub admin page

export const routes: Routes = [

  
  { path: 'home', component: HomePageComponent, canActivate: [AuthGuardService], data: { module: 'home' } },

  // sales 
  { path: 'leads', component: LeadsComponent, canActivate: [AuthGuardService], data: { module: 'leads' } },
  { path: 'enquiry', component: EnquiryComponent, canActivate: [AuthGuardService], data: { module: 'enquiry' } },
  { path: 'quotation', component: QuotationComponent, canActivate: [AuthGuardService], data: { module: 'quotation' } },
  { path: 'buy-rate-master', component: BuyRateMasterComponent, canActivate: [AuthGuardService], data: { module: 'buy-rate-master' } },

  // exports

  { path: 'exp-contract', component: ExpContractComponent, canActivate: [AuthGuardService], data: { module: 'exp-contract' } },
  { path: 'exp-booking', component: ExportComponent, canActivate: [AuthGuardService], data: { module: 'exp-booking' } },
  { path: 'old-exp-booking', component: OldExportComponent, canActivate: [AuthGuardService], data: { module: 'old-exp-booking' } },
  { path: 'exp-shipping-bill', component: ExpShippingBillComponent, canActivate: [AuthGuardService], data: { module: 'exp-shipping-bill' } },
  { path: 'exp-billing', component: ExpBillingComponent, canActivate: [AuthGuardService], data: { module: 'exp-billing' } },
  { path: 'exp-airway-bill', component: ExpAirwayBillComponent, canActivate: [AuthGuardService], data: { module: 'exp-airway-bill' } },
  { path: 'exp-bill-of-lading', component: ExpBillLandingComponent, canActivate: [AuthGuardService], data: { module: 'exp-bill-of-lading' } },


 //  import
  // Contract IMP = the Export Contract screen for import shipment types (same contracts table)
  { path: 'imp-contract', component: ExpContractComponent, canActivate: [AuthGuardService], data: { module: 'imp-contract', bookingModule: 'IMP' } },
  { path: 'imp-booking', component: ImportComponent, canActivate: [AuthGuardService], data: { module: 'imp-booking' } },
  { path: 'imp-bill-entry', component: ImpBillEntryComponent, canActivate: [AuthGuardService], data: { module: 'imp-bill-entry' } },
  // Billing CHA = the Export Billing screen working on import bookings (same bill table and bill numbers)
  { path: 'imp-billing', component: ExpBillingComponent, canActivate: [AuthGuardService], data: { module: 'imp-billing', bookingModule: 'IMP' } },


  // masters
  { path: 'companies', component: CompanyMasterComponent, canActivate: [AuthGuardService], data: { module: 'companies' } },
  // Masters → Custom Report (admins only — the backend refuses everyone else)
  { path: 'custom-report', component: CustomReportComponent, canActivate: [AuthGuardService], data: { module: 'custom-report' } },
  { path: 'port-master', component: MasterCrudComponent, canActivate: [AuthGuardService], data: { module: 'port-master', master: 'ports' } },
  { path: 'vessel-master', component: MasterCrudComponent, canActivate: [AuthGuardService], data: { module: 'vessel-master', master: 'vessels' } },
  { path: 'export-charge-types', component: MasterCrudComponent, canActivate: [AuthGuardService], data: { module: 'export-charge-types', master: 'export-charge-types' } },
  { path: 'quotation-charge-types', component: MasterCrudComponent, canActivate: [AuthGuardService], data: { module: 'quotation-charge-types', master: 'quotation-charge-types' } },
  { path: 'dropdown-options', component: MasterCrudComponent, canActivate: [AuthGuardService], data: { module: 'dropdown-options', master: 'dropdown-options' } },

  { path: 'accounts', component: AccountsComponent, canActivate: [AuthGuardService], data: { module: 'accounts' } },
  { path: 'administrator', component: AdministratorComponent, canActivate: [AuthGuardService], data: { module: 'administrator' } },
  { path: 'employees', component: EmployeesComponent, canActivate: [AuthGuardService], data: { module: 'employees' } },
  { path: 'logs', component: ActivityLogsComponent, canActivate: [AuthGuardService], data: { module: 'logs' } },
  { path: 'recycle-bin', component: RecycleBinComponent, canActivate: [AuthGuardService], data: { module: 'recycle-bin' } },




  { path: 'login', component: LoginPageComponent },
  { path: 'forget-password', component: ForgetPasswordComponent },
  { path: 'reset-password', component: ResetPasswordComponent },
  { path: '', component: LoginPageComponent },
  { path: '**', component: PageNotFoundComponent },
];
