import { CommonModule } from '@angular/common';
import { Component, OnInit, OnDestroy, ViewChild, ElementRef } from '@angular/core';
import { FormGroup, FormControl, ReactiveFormsModule, FormsModule } from '@angular/forms';

import { ApiService } from '../../../services/api/api.service';
import { UNIT_OPTIONS, hasUnit } from '../../../services/units/unit-options';
import { ContractRates, markLine, unmarkLine, contractNote, discountPct } from '../../../services/contract/contract-rates';
import { PortPickerComponent } from '../../../components/port-picker/port-picker.component';
import { CompanyPickerComponent } from '../../../components/company-picker/company-picker.component';
import { CompanyFormComponent } from '../../../components/company-form/company-form.component';

declare var $: any;
declare var intlTelInput: any;

@Component({
  selector: 'app-quotation',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule, CompanyPickerComponent, CompanyFormComponent, PortPickerComponent],
  templateUrl: './quotation.component.html',
  styleUrl: './quotation.component.scss'
})
export class QuotationComponent implements OnInit, OnDestroy {

  @ViewChild('mobileInput') mobileInputRef!: ElementRef<HTMLInputElement>;
  @ViewChild('applicableSelect') applicableSelectRef!: ElementRef;
  @ViewChild('packageSelect') packageSelectRef!: ElementRef;
  private itiInstance: any = null;

  private searchTimer: any = null;
  private delay = 400;

  quotation: FormGroup = new FormGroup({});
  followUp: FormGroup = new FormGroup({});
  version: FormGroup = new FormGroup({});
  chargeTypeForm: FormGroup = new FormGroup({});

  /** Charge Type popup: a foreign-currency charge (USD freight, FSC …) defaults to no GST; back to INR restores 18% */
  private ctGstAuto = false;
  onCtCurrency(form: FormGroup) {
    const cur = `${form.value.currency || 'INR'}`.toUpperCase();
    if (cur !== 'INR') {
      if (form.value.gstApplicable || +form.value.gstPercent) this.ctGstAuto = true;
      form.patchValue({ gstApplicable: false, gstPercent: '0' });
    } else if (this.ctGstAuto) {
      this.ctGstAuto = false;
      form.patchValue({ gstApplicable: true, gstPercent: '18' });
    }
  }

  quotations: any[] = [];
  config: any = {};

  deleteId: any = null;
  selectedIds: Set<number> = new Set<number>();
  deleteIds: number[] = [];

  isLoading = true;
  isUploading = false;

  currentQuotationId: any = null;
  progressUpdates: any[] = [];
  attachments: any[] = [];
  versions: any[] = [];
  pendingAttachment: File | null = null;

  // Master dropdowns
  cargoTypes: string[] = [];
  packageTypes: string[] = [];
  shipmentTerms: string[] = [];
  templates: string[] = [];
  followTypes: string[] = [];
  salesContacts: string[] = [];
  packageDetailsList: string[] = [];

  wtUnits: string[] = ['KGS', 'LBS', 'TON'];
  currencies: string[] = ['INR', 'USD', 'EUR', 'GBP', 'AED'];
  versionStatuses: string[] = ['DRAFT', 'SENT', 'FINALIZED', 'APPROVED', 'REJECTED'];

  // Shipment types (fixed)
  shipmentTypes: string[] = [
    'EXP_SEA_FCL', 'EXP_SEA_LCL', 'EXP_AIR',
    'IMP_SEA_FCL', 'IMP_SEA_LCL', 'IMP_AIR',
    'EXP_OTHERS', 'IMP_OTHERS', 'IMP_EXBOND', 'IMP_BREAKBULK',
    'CROSSCOUNTRY_EXP_FCL', 'CROSSCOUNTRY_EXP_LCL', 'CROSSCOUNTRY_EXP_AIR',
    'CROSSCOUNTRY_IMP_FCL', 'CROSSCOUNTRY_IMP_LCL', 'CROSSCOUNTRY_IMP_AIR',
  ];

  applicableToOptions: string[] = ['Freight Forwarder', 'Customs Clearance Agent', 'Handling Agent', 'Liner Agent'];
  stackableOptions: string[] = ['STACKABLE', 'NON STACKABLE'];
  stuffingTypes: string[] = ['FACTORY', 'DOCK / CFS'];

  // Container modal (shipment)
  containers: any[] = [];
  containerTypes: string[] = ['20 GP', '40 GP', '20 HC', '40 HC', '20 FR', '40 FR', '20 OT', '40 OT', '20 REF', '40 REF', '45 FT', '20 TK', '40 TK', 'FLEXI TANK', 'ISO TANK', '20 HD'];

  // Version modal + item detailed popup
  versionCharges: any[] = [];
  versionItem: any = {};
  editingItemIndex: number | null = null;

  categoryTypes: string[] = ['ORIGIN CHARGES', 'FREIGHT CHARGES', 'DESTINATION CHARGES', 'OTHER CHARGES'];
   chargeTypes: any[] = [];
  unitOptions: string[] = UNIT_OPTIONS;
  hasUnit = hasUnit;
  roundingModes: string[] = ['NONE', 'ROUND UP', 'ROUND DOWN', 'NEAREST'];
  sacCodes: string[] = [];   // Masters → Dropdown Options → SAC Code
  printFormats: string[] = ['QUOTATION NORMAL', 'QUOTATION DETAILED'];
  approvers: string[] = ['ADMIN'];
  gstPercent = 18;

  masterType = '';
  masterLabel = '';
  masterName = '';


  // dropdown options for the charge-type modal
modes: string[] = ['DIRECT EXPENSES','DIRECT INCOMES','INDIRECT EXPENSES','INDIRECT INCOMES','CURRENT LIABILITIES','LOANS (LIABILITY)','CURRENT ASSETS','DUTIES & TAXES'];
ledgerGroups: string[] = ['PURCHASE ACCOUNTS','SALES ACCOUNTS','DIRECT EXPENSES','INDIRECT EXPENSES','CURRENT ASSETS','CURRENT LIABILITIES','DUTIES & TAXES'];
openingBalanceTypes: string[] = ['Dr','Cr'];
chargeApplicableTo: string[] = ['ALL','EXPORT','IMPORT'];
activeOptions: string[] = ['ACTIVE','INACTIVE'];
serviceTaxCategories: string[] = ['C&F','GTA','OTHER'];
payableByOptions: string[] = ['S','B'];



  constructor(private api: ApiService) {}

  ngOnInit(): void {
    this.config = {
      limit: 10, currentPage: 1, totalItems: 0,
      quotationNo: '', quotationRef: '', contactName: '', company: '',
      shipmentType: '', shipmentTerm: '', customerType: '', quotationType: '',
      template: '', status: 'null', dateFrom: '', dateTo: ''
    };
    this.initForm();
    this.initFollowUpForm();
    this.initVersionForm();
    this.initChargeTypeForm();
    this.loadMasters();
    this.loadCompaniesAndVessels();
    this.loadChargeTypes();
    this.loadQuotations(true);
  }

  ngAfterViewInit(): void {
    if (this.mobileInputRef?.nativeElement && typeof intlTelInput !== 'undefined') {
      this.itiInstance = intlTelInput(this.mobileInputRef.nativeElement, {
        initialCountry: 'in',
        separateDialCode: true,
        utilsScript: 'assets/libs/intl-tel-input/build/js/utils.js',
      });
      const syncMobile = () => {
        this.quotation.patchValue({ mobile: this.itiInstance.getNumber() || this.mobileInputRef.nativeElement.value });
      };
      this.mobileInputRef.nativeElement.addEventListener('input', syncMobile);
      this.mobileInputRef.nativeElement.addEventListener('countrychange', syncMobile);
    }
  }

  ngOnDestroy(): void {
    this.itiInstance?.destroy();
    if (this.searchTimer) clearTimeout(this.searchTimer);
  }

  // ===================== SHIPMENT-TYPE MODE HELPERS =====================

  private st(): string { return (this.quotation.value.shipmentType || '').toUpperCase(); }
  isAir(): boolean { return this.st().includes('AIR'); }
  isFcl(): boolean { return this.st().includes('FCL'); }
  isLcl(): boolean { return this.st().includes('LCL'); }
  isSea(): boolean { return this.st().includes('SEA') || this.isFcl() || this.isLcl(); }

  onShipmentTypeChange() {
    if (!this.isFcl()) { this.containers = []; this.quotation.patchValue({ noOfContainer: '', stuffingType: '' }); }
    if (!this.isAir()) this.quotation.patchValue({ volumetricWeight: '', stackable: '', airLiner: '', flight: '' });
    if (!this.isSea()) this.quotation.patchValue({ volumeCbm: '', liner: '', vessel: '', voyageNo: '' });
  }

  // ===================== SHIPMENT CONTAINERS =====================

  openContainerModal() {
    if (!this.isFcl()) { this.api.solidErrorMessage('Container details apply to FCL shipments only'); return; }
    if (!this.containers.length) this.addContainerRow();
    $('#containerModal').modal('show');
  }
  addContainerRow() { this.containers.push({ noOfContainer: 1, containerType: '' }); }
  removeContainerRow(i: number) { this.containers.splice(i, 1); this.syncContainerSummary(); }
  saveContainers() { this.syncContainerSummary(); $('#containerModal').modal('hide'); }
  syncContainerSummary() {
    const parts = this.containers.filter(c => c.containerType).map(c => `${c.noOfContainer || 1}*${c.containerType}`);
    this.quotation.patchValue({ noOfContainer: parts.join(', ') });
  }

  // ===================== COMPANIES / VESSELS (Liner, Overseas Agent, Party Ref, Vessel dropdowns) =====================

  companies: any[] = [];
  vessels: any[] = [];

  loadCompaniesAndVessels() {
    this.api.post('company/getCompanies', {}).subscribe({
      next: (r: any) => this.companies = r?.data || [], error: () => {},
    });
    this.api.post('vessel/getVessels', {}).subscribe({
      next: (r: any) => this.vessels = r?.data || [], error: () => {},
    });
  }
  // ── Customer company (Main → Company) ← Company Master, like the booking parties ──
  @ViewChild(CompanyFormComponent) companyForm!: CompanyFormComponent;

  /** the Company Master record for the company typed / picked in the quotation */
  quotedCompany(): any {
    const name = `${this.quotation?.value?.company || ''}`.trim().toUpperCase();
    return name ? this.companies.find(c => c.companyName === name) || null : null;
  }
  /** Branch dropdown = cities of that company (keeps an old saved value visible) */
  companyBranches(): string[] {
    const c = this.quotedCompany();
    const cities: string[] = c ? (c.branches || []).map((b: any) => b.city) : [];
    const cur = this.quotation?.value?.branch;
    return cur && !cities.includes(cur) ? [cur, ...cities] : cities;
  }
  /** fill branch, address and contact from a branch of the company */
  private fillFromBranch(c: any, city?: string) {
    const b = (c.branches || []).find((x: any) => x.city === city) || (c.branches || []).find((x: any) => x.isDefault) || c.branches?.[0];
    if (!b) return;
    const patch: any = { branch: b.city || '' };
    if (b.address) patch.address = b.address;
    if (b.contactPerson) patch.contactName = b.contactPerson;
    if (b.email) patch.email = b.email;
    this.quotation.patchValue(patch);
    if (b.phone) {
      if (this.itiInstance) { this.itiInstance.setNumber(b.phone); this.quotation.patchValue({ mobile: this.itiInstance.getNumber() || b.phone }); }
      else this.quotation.patchValue({ mobile: b.phone });
      if (this.mobileInputRef?.nativeElement && !this.itiInstance) this.mobileInputRef.nativeElement.value = b.phone;
    }
  }
  /** picked from the dropdown (or typed a name that matches none → New Company) */
  onCompanyPicked(c: any) {
    if (!c) { this.quotation.patchValue({ customerType: 'NEW_COMPANY' }); return; }
    this.quotation.patchValue({ company: c.companyName, customerType: 'EXISTING_COMPANY' });
    this.fillFromBranch(c);
  }
  onBranchPicked() {
    const c = this.quotedCompany();
    if (c) this.fillFromBranch(c, this.quotation.value.branch);
  }
  /** "+" next to Company → Add Company popup with the typed name */
  addCompany() {
    const typed = this.quotedCompany() ? '' : this.quotation.value.company;
    this.companyForm.openNew(undefined, typed);
  }
  onCompanySaved(c: any) {
    this.api.post('company/getCompanies', {}).subscribe({
      next: (r: any) => {
        this.companies = r?.data || [];
        const saved = this.companies.find(x => x.id === c?.id) || this.companies.find(x => x.companyName === c?.companyName);
        if (saved) this.onCompanyPicked(saved);
      },
      error: () => {},
    });
  }

  /** every company in every dropdown — company type is only information (a shipper can also be a liner) */
  companiesOf(_type?: string): any[] { return this.companies; }

  /** vessels of the chosen liner; every vessel when the liner has none in Vessel Master */
  get linerVessels(): any[] {
    const liner = `${this.quotation.value.liner || ''}`.trim().toUpperCase();
    const own = liner ? this.vessels.filter(v => `${v.liner || ''}`.toUpperCase() === liner) : [];
    return own.length ? own : this.vessels;
  }
  hasVessel(name: any) { return this.linerVessels.some(v => v.vesselName === name); }

  /** a saved value that isn't in the list (old free-text entry) is still shown in the dropdown */
  hasPackageDetail(v: any) { return this.packageDetailsList.includes(v); }

  /** old quotations stored Transit Time as text ("25 DAYS"); the date-time box can only show yyyy-MM-ddTHH:mm */
  get transitTimeLegacy(): string {
    const v = `${this.quotation.value.transitTime || ''}`;
    return v && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v) ? v : '';
  }

  // ===================== MASTERS =====================

  loadMasters() {
    this.api.post('master/getMasters', {}).subscribe({
      next: (res: any) => {
        const d = res?.data || {};
        this.cargoTypes    = d.cargoTypes    || [];
        this.packageTypes  = d.packageTypes  || [];
        // Masters → Dropdown Options → SAC Code; the standard codes until that has entries
        this.sacCodes      = (d.sacCodes || []).length ? d.sacCodes : ['996511', '996521', '996711', '996712', '996713', '996719', '996791', '996799', '998519'];
        this.shipmentTerms = d.shipmentTerms || [];
        this.templates     = d.templates     || [];
        this.followTypes   = d.followTypes   || [];
        this.salesContacts = d.salesContacts || [];
        this.packageDetailsList = d.packageDetails || [];
      },
      error: (err: any) => this.api.exceptionHandling(err)
    });
  }

  addMasterOption(type: string, label: string) {
    this.masterType = type; this.masterLabel = label; this.masterName = '';
    $('#addMasterModal').modal('show');
  }

  saveMasterOption() {
    const name = (this.masterName || '').trim();
    if (!name) { this.api.solidErrorMessage(`${this.masterLabel} name is required`); return; }
    this.api.post('master/addMaster', { type: this.masterType, name }).subscribe({
      next: () => {
        this.api.successMessage(`${this.masterLabel} added..!`);
        $('#addMasterModal').modal('hide'); this.masterName = ''; this.loadMasters();
        if (this.masterType === 'PACKAGE_DETAILS') {
          setTimeout(() => this.initSelect2Single(this.packageSelectRef, 'packageDetails', this.quotation.value.packageDetails), 300);
        }
      },
      error: (err: any) => { this.api.exceptionHandling(err); this.api.solidErrorMessage(err?.error?.message || 'Could not add option'); }
    });
  }

  // ===================== FORMS =====================

  initForm() {
    this.quotation = new FormGroup({
      id: new FormControl(''),
      enquiryId: new FormControl(''),
      customerType: new FormControl('EXISTING_COMPANY'),
      company: new FormControl(''),
      branch: new FormControl(''),
      contactName: new FormControl(''),
      email: new FormControl(''),
      designation: new FormControl(''),
      mobile: new FormControl(''),
      landline: new FormControl(''),
      address: new FormControl(''),
      quotationNo: new FormControl(''),
      quotationDate: new FormControl(''),
      quotationRef: new FormControl(''),
      applicableTo: new FormControl([]),
      quotationType: new FormControl('NORMAL'),
      salesContact: new FormControl(''),
      pricingExecutive: new FormControl(''),
      template: new FormControl(''),
      status: new FormControl(1),
      shipmentType: new FormControl(''),
      placeOfReceipt: new FormControl(''),
      originPort: new FormControl(''),
      destinationPort: new FormControl(''),
      placeOfDelivery: new FormControl(''),
      packageDetails: new FormControl(''),
      noOfPackages: new FormControl(''),
      packageType: new FormControl(''),
      shipmentTerm: new FormControl(''),
      cargoType: new FormControl(''),
      dgCargo: new FormControl(false),
      wtUnit: new FormControl('KGS'),
      netWt: new FormControl(''),
      grossWt: new FormControl(''),
      chargeWt: new FormControl(''),
      overseasAgent: new FormControl(''),
      partyRef: new FormControl(''),
      cutOffDate: new FormControl(''),
      etd: new FormControl(''),
      eta: new FormControl(''),
      transitTime: new FormControl(''),
      pickupDeliveryTerm: new FormControl(''),
      additionalInfo1: new FormControl(''),
      additionalInfo2: new FormControl(''),
      invoiceValue: new FormControl(''),
      invoiceCurrency: new FormControl(''),
      noOfContainer: new FormControl(''),
      stuffingType: new FormControl(''),
      volumetricWeight: new FormControl(''),
      stackable: new FormControl(''),
      airLiner: new FormControl(''),
      flight: new FormControl(''),
      volumeCbm: new FormControl(''),
      liner: new FormControl(''),
      vessel: new FormControl(''),
      voyageNo: new FormControl(''),
      pickupLocation: new FormControl(''),
      deliveryLocation: new FormControl(''),
      description: new FormControl(''),
      remarks: new FormControl(''),
      termsConditions: new FormControl(''),
    });
  }

  initFollowUpForm() {
    this.followUp = new FormGroup({
      id: new FormControl(''),
      quotationId: new FormControl(''),
      followType: new FormControl(''),
      contactPerson: new FormControl(''),
      visitDate: new FormControl(''),
      nextFollowupDate: new FormControl(''),
      inTime: new FormControl(''),
      outTime: new FormControl(''),
      callActivity: new FormControl(''),
      nextAction: new FormControl(''),
    });
  }

  initVersionForm() {
    this.version = new FormGroup({
      id: new FormControl(''),
      quotationId: new FormControl(''),
      versionNo: new FormControl(''),
      versionDate: new FormControl(''),
      validityDays: new FormControl(''),
      validityDate: new FormControl(''),
      versionStatus: new FormControl('DRAFT'),
      remark: new FormControl(''),
      approvedBy: new FormControl(''),
      printFormat: new FormControl('QUOTATION DETAILED'),
      roundingMode: new FormControl('NONE'),
      netTotal: new FormControl(0),
      gstTotal: new FormControl(0),
      grossTotal: new FormControl(0),
      amountInWords: new FormControl(''),
      createdBy: new FormControl(''),
    });
  }

  initChargeTypeForm() {
  this.chargeTypeForm = new FormGroup({
    id: new FormControl(''),
    mode: new FormControl('DIRECT EXPENSES'),
    chargeName: new FormControl(''),
    chargeDescription: new FormControl(''),
    chargeCode: new FormControl(''),
    accountingName: new FormControl(''),
    ledgerGroup: new FormControl(''),
    openingBalanceType: new FormControl(''),
    ledgerOpeningBalance: new FormControl('0'),
    ledgerBalanceDate: new FormControl(''),
    applicableTo: new FormControl('ALL'),
    defaultRate: new FormControl(''),
    currency: new FormControl('USD'),
    sequenceNo: new FormControl(''),
    isActive: new FormControl('ACTIVE'),
    gstApplicable: new FormControl(false),
    gstPercent: new FormControl(''),
    shipmentType: new FormControl(''),
    incotermsChargeGroup: new FormControl(''),
    serviceTaxCategory: new FormControl('C&F'),
    payableBy: new FormControl(''),
    serviceAccountingCode: new FormControl(''),
    brokerage: new FormControl(''),
  });
}


  onValidityDaysChange() {
    const days = +this.version.value.validityDays || 0;
    const base = this.version.value.versionDate ? new Date(this.version.value.versionDate) : new Date();
    if (days) { base.setDate(base.getDate() + days); this.version.patchValue({ validityDate: base.toISOString().slice(0, 10) }); }
  }

  // ===================== QUOTATION CRUD =====================

  loadQuotations(showLoader: boolean) {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      if (showLoader) this.isLoading = true;
      const limit = +this.config.limit || 10;
      const offset = (+this.config.currentPage - 1) * limit;

      const payload: any = { limit, offset };
      if (this.config.quotationNo?.trim())  payload.quotationNo  = this.config.quotationNo.trim();
      if (this.config.quotationRef?.trim()) payload.quotationRef = this.config.quotationRef.trim();
      if (this.config.contactName?.trim())  payload.contactName  = this.config.contactName.trim();
      if (this.config.company?.trim())      payload.company      = this.config.company.trim();
      if (this.config.shipmentType)         payload.shipmentType  = this.config.shipmentType;
      if (this.config.shipmentTerm)         payload.shipmentTerm  = this.config.shipmentTerm;
      if (this.config.customerType)         payload.customerType  = this.config.customerType;
      if (this.config.quotationType)        payload.quotationType = this.config.quotationType;
      if (this.config.template)             payload.template      = this.config.template;
      if (this.config.dateFrom)             payload.dateFrom      = this.config.dateFrom;
      if (this.config.dateTo)               payload.dateTo        = this.config.dateTo;
      if (this.config.status !== 'null' && this.config.status !== null && this.config.status !== undefined) {
        payload.status = Number(this.config.status);
      }

      this.api.post('quotation/getQuotations', payload).subscribe({
        next: (res: any) => {
          this.quotations = (res?.data || []).filter((x: any) => x.status == 0 || x.status == 1);
          this.config.totalItems = res?.count ?? 0;
          this.isLoading = false;
        },
        error: (err: any) => { this.isLoading = false; this.api.exceptionHandling(err); }
      });
    }, this.delay);
  }

  clearFilters() {
    this.config = {
      ...this.config,
      quotationNo: '', quotationRef: '', contactName: '', company: '',
      shipmentType: '', shipmentTerm: '', customerType: '', quotationType: '',
      template: '', status: 'null', dateFrom: '', dateTo: '', currentPage: 1
    };
    this.loadQuotations(true);
  }

  openQuotation() {
    this.quotation.reset();
    this.quotation.patchValue({ status: 1, customerType: 'EXISTING_COMPANY', quotationType: 'NORMAL', wtUnit: 'KGS', dgCargo: false, applicableTo: [] });
    this.currentQuotationId = null;
    this.progressUpdates = []; this.attachments = []; this.versions = [];
    this.pendingAttachment = null; this.containers = [];
    $('#quotationModal').modal('show');
    setTimeout(() => this.itiInstance?.setNumber(''), 200);
    this.setupMultiSelects();
  }

  editQuotation(data: any) {
    this.quotation.patchValue({ ...data });
    let a = data.applicableTo;
    if (typeof a === 'string') { try { a = JSON.parse(a); } catch { a = a ? [a] : []; } }
    this.quotation.patchValue({ applicableTo: Array.isArray(a) ? a : [] });

    this.currentQuotationId = data.id;
    this.loadProgressUpdates(data.id);
    this.loadAttachments(data.id);
    this.loadVersions(data.id);

    // containers may come back as JSON text (MariaDB); older rows only have the "1*20 GP, 2*40 HC" summary
    let rows: any = data.containers;
    if (typeof rows === 'string') { try { rows = JSON.parse(rows); } catch { rows = []; } }
    this.containers = Array.isArray(rows) ? rows.map((c: any) => ({ ...c })) : [];
    if (!this.containers.length && data.noOfContainer) {
      this.containers = `${data.noOfContainer}`.split(',').map(p => p.trim()).filter(Boolean).map(p => {
        const m = p.match(/^(\d+)\s*[*xX×]\s*(.+)$/);
        return m ? { noOfContainer: +m[1], containerType: m[2].trim() } : { noOfContainer: 1, containerType: p };
      });
    }
    if (this.containers.length) this.syncContainerSummary();

    $('#quotationModal').modal('show');
    setTimeout(() => this.itiInstance?.setNumber(data.mobile || ''), 200);
    this.setupMultiSelects(this.quotation.value);
  }

  closeQuotation() {
    this.destroyMultiSelects();
    $('#quotationModal').modal('hide');
    this.quotation.reset();
    this.currentQuotationId = null;
    this.progressUpdates = []; this.attachments = []; this.versions = [];
    this.pendingAttachment = null; this.containers = [];
  }

  upsertQuotation() {
    if (!this.quotation.value.company?.trim()) { this.api.solidErrorMessage('Company is required'); return; }
    this.isUploading = true;
    const isUpdate = !!this.quotation.value.id;
    const url = isUpdate ? 'quotation/update' : 'quotation/create';

    const payload = {
      ...this.quotation.getRawValue(),
      mobile: this.getFullMobileNumber(),
      containers: this.containers,
    };

    this.api.post(url, payload).subscribe({
      next: (res: any) => {
        this.isUploading = false;
        this.api.successMessage(isUpdate ? 'Updated Successfully..!' : 'Created Successfully..!');
        if (!isUpdate && res?.data?.id) {
          this.currentQuotationId = res.data.id;
          this.quotation.patchValue({ id: res.data.id, quotationNo: res.data.quotationNo, path: res.data.path });
        }
        $('#quotationModal').modal('hide');
        this.loadQuotations(false);
      },
      error: (err: any) => {
        this.isUploading = false;
        this.api.exceptionHandling(err);
        this.api.solidErrorMessage(err?.error?.message || err?.message || 'Something went wrong');
      }
    });
  }

  cloneQuotation() {
    if (!this.currentQuotationId) { this.api.solidErrorMessage('Save the quotation first, then clone.'); return; }
    const raw = { ...this.quotation.getRawValue(), containers: this.containers };
    delete raw.id; delete raw.quotationNo;
    this.api.post('quotation/create', raw).subscribe({
      next: (res: any) => {
        this.api.successMessage('Quotation cloned..!');
        this.loadQuotations(false);
        if (res?.data) this.editQuotation(res.data);
      },
      error: (err: any) => this.api.exceptionHandling(err)
    });
  }

  // ===================== VERSIONS =====================

  /** MariaDB returns JSON columns as text — turn them back into arrays */
  private toArr(v: any): any[] {
    if (Array.isArray(v)) return v;
    if (typeof v === 'string') { try { const x = JSON.parse(v || '[]'); return Array.isArray(x) ? x : []; } catch { return []; } }
    return [];
  }

  loadVersions(quotationId: any) {
    this.api.post('quotation/getVersions', { quotationId }).subscribe({
      next: (res: any) => {
        this.versions = (res?.data || []).map((v: any) => ({
          ...v,
          charges: this.toArr(v.charges).map((c: any) => ({ ...c, containerSplit: this.toArr(c?.containerSplit) })),
        }));
      },
      error: (err: any) => this.api.exceptionHandling(err)
    });
  }

  openVersion(existing?: any) {
    if (!this.currentQuotationId) { this.api.solidErrorMessage('Save the quotation first.'); return; }
    this.version.reset();
    this.versionCharges = this.toArr(existing?.charges).map((c: any) => ({ ...JSON.parse(JSON.stringify(c)), containerSplit: this.toArr(c?.containerSplit) }));
    this.version.patchValue({
      ...(existing || {}),
      quotationId: this.currentQuotationId,
      versionStatus: existing?.versionStatus || 'DRAFT',
      printFormat: existing?.printFormat || 'QUOTATION DETAILED',
      roundingMode: existing?.roundingMode || 'NONE',
    });
    this.recalcVersion();
    $('#versionModal').modal('show');
  }

  /** latest saved version of this quotation (list comes newest first) */
  get prevVersion(): any { return this.versions.find(v => v.id !== this.version.value.id) || null; }

  /** fills the new version with the previous version's charges and settings; number, date and status stay as they are */
  copyPrevVersion() {
    const p = this.prevVersion;
    if (!p) { this.api.solidErrorMessage('No previous version to copy'); return; }
    if (this.versionCharges.length && !confirm(`Replace the ${this.versionCharges.length} charge line(s) here with version ${p.versionNo || ''}'s?`)) return;
    this.versionCharges = this.toArr(p.charges).map((c: any) => {
      const x = JSON.parse(JSON.stringify(c));
      delete x.id; delete x.versionId;
      return { ...x, containerSplit: this.toArr(x.containerSplit).map((r: any) => { const y = { ...r }; delete y.id; return y; }) };
    });
    this.version.patchValue({
      validityDays: p.validityDays ?? '',
      remark: p.remark || '',
      approvedBy: p.approvedBy || '',
      printFormat: p.printFormat || 'QUOTATION DETAILED',
      roundingMode: p.roundingMode || 'NONE',
    });
    if (p.validityDays) this.onValidityDaysChange();
    this.recalcVersion();
    this.api.successMessage(`Copied ${this.versionCharges.length} charge line(s) from version ${p.versionNo || ''}`);
  }

  saveVersion() {
      const bad = this.versionCharges.find(c => this.needsExRate(c));
  if (bad) {
    this.api.solidErrorMessage(`Check Exchange Rate (${bad.chargeType || bad.categoryType || 'a charge'})`);
    return;
  }
    const v = { ...this.version.getRawValue(), charges: this.versionCharges };
    const isUpdate = !!v.id;
    const url = isUpdate ? 'quotation/updateVersion' : 'quotation/addVersion';
    this.api.post(url, v).subscribe({
      next: () => {
        this.api.successMessage(isUpdate ? 'Version updated..!' : 'Version added..!');
        this.closeVersion();
        this.loadVersions(this.currentQuotationId);
      },
      error: (err: any) => this.api.exceptionHandling(err)
    });
  }

  closeVersion() { $('#versionModal').modal('hide'); this.version.reset(); this.versionCharges = []; }

  removeCharge(i: number) { this.versionCharges.splice(i, 1); this.recalcVersion(); }

  recalcVersion() {
    const net = this.versionCharges.reduce((s, c) => s + (+c.sellingAmount || 0), 0);
    const gst = this.versionCharges.reduce((s, c) => s + (+c.gstAmount || 0), 0);
    let gross = net + gst;
    switch (this.version.value.roundingMode) {
      case 'ROUND UP':   gross = Math.ceil(gross);  break;
      case 'ROUND DOWN': gross = Math.floor(gross); break;
      case 'NEAREST':    gross = Math.round(gross); break;
    }
    this.version.patchValue({
      netTotal: +net.toFixed(2),
      gstTotal: +gst.toFixed(2),
      grossTotal: +gross.toFixed(2),
      amountInWords: this.numberToWords(Math.round(gross)) + ' ONLY',
    });
  }

  // ---- Version Item Detailed popup ----

  private blankItem() {
    return {
      chargeTypeId: '', categoryType: '', chargeType: '', chargeDescription: '',
      unit: 'CONTAINER', currency: 'USD',
      buyingRate: 0, sellingRate: 0, noOfUnits: 1, exRate: 1,
      buyingAmount: 0, sellingAmount: 0, pl: 0,
      atActuals: false, ifApplicable: false, gst: true,
      gstPer: this.gstPercent, cess1: 0, cess2: 0, gstAmount: 0,
      remarks: '', containerSplit: [],
    };
  }

  openVersionItem(existing?: any, index?: number) {
    this.editingItemIndex = (index ?? null);
    this.versionItem = existing
      ? { ...this.blankItem(), ...existing, containerSplit: [...this.toArr(existing.containerSplit)] }
      : this.blankItem();
    this.contractRates.clear();          // pick up contracts added since
      if (!this.versionItem.chargeTypeId && this.versionItem.chargeType) {
  const ct = this.chargeTypes.find((t: any) => t.chargeName === this.versionItem.chargeType);
  if (ct) this.versionItem.chargeTypeId = ct.id;
}
    $('#versionItemModal').modal('show');
  }

  // ===================== GET RATES FROM CONTRACT (Export → Contract) =====================

  contractList: any[] = [];
  contractPick: any = null;          // chosen contract
  contractLines: any[] = [];         // its lines, each with { pick, qty }
  contractExRates: Record<string, number> = {};
  contractDate = '';
  contractShowAll = false;
  contractTotalOnDate = 0;
  contractLoading = false;

  openContractRates() {
    const q = this.quotation.value;
    if (!q.company) { this.api.solidErrorMessage('Select the quotation company first'); return; }
    this.contractDate = this.version.value.versionDate || new Date().toISOString().slice(0, 10);
    this.contractShowAll = false;
    this.contractPick = null; this.contractLines = []; this.contractExRates = {};
    this.loadContracts();
    $('#contractRatesModal').modal('show');
  }

  loadContracts() {
    const q = this.quotation.value;
    this.contractLoading = true;
    this.api.post('expContract/forQuotation', {
      company: q.company, shipmentType: q.shipmentType, originPort: q.originPort, destinationPort: q.destinationPort,
      date: this.contractDate, all: this.contractShowAll,
    }).subscribe({
      next: (r: any) => {
        this.contractLoading = false;
        this.contractList = r?.data || [];
        this.contractTotalOnDate = r?.totalOnDate || 0;
        if (this.contractList.length === 1) this.pickContract(this.contractList[0]);
        else if (this.contractPick && !this.contractList.some(c => c.id === this.contractPick.id)) { this.contractPick = null; this.contractLines = []; }
      },
      error: (e: any) => { this.contractLoading = false; this.api.exceptionHandling(e); },
    });
  }

  /** quantity for a contract line: the shipment's count of that container type */
  private contractQty(l: any): { qty: number; inShipment: boolean } {
    if (l.unit !== 'CONTAINER') return { qty: 1, inShipment: true };
    if (!this.containers.length) return { qty: 1, inShipment: true };
    if (!l.containerType) return { qty: this.containers.reduce((s, c) => s + (+c.noOfContainer || 0), 0) || 1, inShipment: true };
    const m = this.containers.find(c => `${c.containerType}`.toUpperCase() === `${l.containerType}`.toUpperCase());
    return m ? { qty: +m.noOfContainer || 1, inShipment: true } : { qty: 1, inShipment: false };
  }

  pickContract(c: any) {
    this.contractPick = c;
    const already = new Set(this.versionCharges.map(x => `${x.chargeType}|${x.containerType || ''}|${x.contractNo || ''}`));
    this.contractLines = (c.lines || []).map((l: any) => {
      const { qty, inShipment } = this.contractQty(l);
      const dup = already.has(`${l.chargeType}|${l.containerType || ''}|${c.contractNo}`);
      // container lines for a type the shipment doesn't have, and lines already taken, start unticked
      return { ...l, qty, inShipment, dup, pick: inShipment && !dup };
    });
    this.contractCurrencies.forEach(cur => { if (!this.contractExRates[cur]) this.contractExRates[cur] = 0; });
  }

  get contractCurrencies(): string[] {
    return Array.from(new Set(this.contractLines.filter(l => l.pick).map(l => `${l.currency || 'INR'}`.toUpperCase()).filter(c => c !== 'INR')));
  }
  get contractPickedCount() { return this.contractLines.filter(l => l.pick).length; }
  get contractAllPicked() { return this.contractLines.length > 0 && this.contractLines.every(l => l.pick); }
  toggleAllContractLines(on: boolean) { this.contractLines.forEach(l => l.pick = on); }

  addContractRates() {
    const picked = this.contractLines.filter(l => l.pick);
    if (!picked.length) { this.api.solidErrorMessage('Tick at least one rate line'); return; }
    const missing = this.contractCurrencies.filter(c => { const r = +this.contractExRates[c] || 0; return r <= 0 || r === 1; });   // same rule as needsExRate
    if (missing.length) { this.api.solidErrorMessage(`Enter the exchange rate for ${missing.join(', ')}`); return; }
    const c = this.contractPick;
    picked.forEach(l => {
      const cur = `${l.currency || 'INR'}`.toUpperCase();
      const item: any = {
        ...this.blankItem(),
        chargeTypeId: l.chargeTypeId || '', categoryType: l.categoryType || '', chargeType: l.chargeType,
        chargeDescription: l.chargeDescription || l.chargeType,
        unit: l.unit || 'CONTAINER', containerType: l.containerType || '', currency: cur,
        exRate: cur === 'INR' ? 1 : +this.contractExRates[cur],
        buyingRate: +l.buyingRate || 0, sellingRate: +l.sellingRate || 0, noOfUnits: +l.qty || 1,
        gst: !!l.gst, gstPer: l.gst ? (+l.gstPer || 0) : 0,
        contractId: c.id, contractNo: c.contractNo,
        remarks: [l.remarks, `Contract ${c.contractNo} (valid ${c.validFrom} to ${c.validTo})`].filter(Boolean).join(' · '),
      };
      if (item.unit === 'CONTAINER' && item.containerType) {
        item.containerSplit = [{ contType: item.containerType, quantity: item.noOfUnits,
          buyingRate: item.buyingRate, buyingAmount: item.buyingRate * item.noOfUnits,
          sellingRate: item.sellingRate, sellingAmount: item.sellingRate * item.noOfUnits }];
      }
      this.calcItem(item);
      this.versionCharges.push(item);
    });
    this.recalcVersion();
    $('#contractRatesModal').modal('hide');
    this.api.successMessage(`${picked.length} rate line${picked.length > 1 ? 's' : ''} added from ${c.contractNo}`);
  }
  closeContractRates() { $('#contractRatesModal').modal('hide'); }

  /** amounts for one charge line (same maths as the item popup) */
  private calcItem(it: any) {
    const ex = +it.exRate || 1, units = +it.noOfUnits || 0;
    it.buyingAmount  = +((+it.buyingRate  || 0) * units * ex).toFixed(2);
    it.sellingAmount = +((+it.sellingRate || 0) * units * ex).toFixed(2);
    it.pl = +(it.sellingAmount - it.buyingAmount).toFixed(2);
    it.gstAmount = it.gst ? +((it.sellingAmount * (+it.gstPer || 0) / 100)).toFixed(2) : 0;
  }

  recalcItem() {
    const it = this.versionItem;
    const ex = +it.exRate || 1, units = +it.noOfUnits || 0;
    it.buyingAmount  = +((+it.buyingRate  || 0) * units * ex).toFixed(2);
    it.sellingAmount = +((+it.sellingRate || 0) * units * ex).toFixed(2);
    it.pl = +(it.sellingAmount - it.buyingAmount).toFixed(2);
    it.gstAmount = it.gst ? +((it.sellingAmount * (+it.gstPer || 0) / 100)).toFixed(2) : 0;
  }

  saveVersionItem(addAnother = false) {
      if (this.needsExRate(this.versionItem)) {
    this.api.solidErrorMessage('Check Exchange Rate');   // 3.7 message
    return;                                              // 3.6 stops the save
  }
    this.recalcItem();
    if (this.editingItemIndex === null) this.versionCharges.push({ ...this.versionItem });
    else this.versionCharges[this.editingItemIndex] = { ...this.versionItem };
    this.recalcVersion();
    if (addAnother) { this.versionItem = this.blankItem(); this.editingItemIndex = null; }
    else $('#versionItemModal').modal('hide');
  }

  closeVersionItem() { $('#versionItemModal').modal('hide'); this.versionItem = {}; this.editingItemIndex = null; }

  // ---- Container Split popup (inside item) ----

  // container types available in the split = the ones chosen for the shipment (No Of Container)

  openContainerSplit() {
  if (!Array.isArray(this.versionItem.containerSplit)) this.versionItem.containerSplit = [];
  if (!this.versionItem.containerSplit.length) this.addSplitRow();   // just one blank row
  $('#containerSplitModal').modal('show');
}

// dropdown options = the container types chosen in the shipment's No Of Container
splitContainerTypes(): string[] {
  const fromShipment = (this.containers || []).map(c => c.containerType).filter(Boolean);
  return fromShipment.length ? Array.from(new Set(fromShipment)) : this.containerTypes;
}

// when a type is picked, pull that container's qty from the shipment grid
onSplitContType(r: any) {
  const match = (this.containers || []).find(c => c.containerType === r.contType);
  if (match) r.quantity = +match.noOfContainer || 1;
  this.recalcSplitRow(r);
}


// splitContainerTypes(): string[] {
//   const fromShipment = (this.containers || []).map(c => c.containerType).filter(Boolean);
//   console.log('splitContainerTypes → this.containers =', this.containers, '→ types =', fromShipment);
//   return fromShipment.length ? Array.from(new Set(fromShipment)) : this.containerTypes;
// }

// openContainerSplit() {
//   console.log('openContainerSplit → shipment containers =', JSON.stringify(this.containers));

//   if (!Array.isArray(this.versionItem.containerSplit)) this.versionItem.containerSplit = [];

//   if (!this.versionItem.containerSplit.length && this.containers?.length) {
//     this.versionItem.containerSplit = this.containers
//       .filter(c => c.containerType)
//       .map(c => ({
//         contType: c.containerType,
//         quantity: +c.noOfContainer || 1,
//         buyingRate: 0, buyingAmount: 0, sellingRate: 0, sellingAmount: 0
//       }));
//     console.log('openContainerSplit → seeded split rows =', JSON.stringify(this.versionItem.containerSplit));
//   }

//   if (!this.versionItem.containerSplit.length) this.addSplitRow();
//   $('#containerSplitModal').modal('show');
// }

//   openContainerSplit() {
//     if (!Array.isArray(this.versionItem.containerSplit)) this.versionItem.containerSplit = [];
//     if (!this.versionItem.containerSplit.length) this.addSplitRow();
//     $('#containerSplitModal').modal('show');
//   }


  addSplitRow() {
    this.versionItem.containerSplit.push({ contType: '', quantity: 1, buyingRate: 0, buyingAmount: 0, sellingRate: 0, sellingAmount: 0 });
  }
  removeSplitRow(i: number) { this.versionItem.containerSplit.splice(i, 1); }
  recalcSplitRow(r: any) {
    r.buyingAmount  = +((+r.buyingRate  || 0) * (+r.quantity || 0)).toFixed(2);
    r.sellingAmount = +((+r.sellingRate || 0) * (+r.quantity || 0)).toFixed(2);
  }

  splitTotalQty(): number { return (this.versionItem.containerSplit || []).reduce((s: number, r: any) => s + (+r.quantity || 0), 0); }
  splitTotalBuying(): number { return (this.versionItem.containerSplit || []).reduce((s: number, r: any) => s + (+r.buyingAmount || 0), 0); }
  splitTotalSelling(): number { return (this.versionItem.containerSplit || []).reduce((s: number, r: any) => s + (+r.sellingAmount || 0), 0); }

  applyContainerSplit() {
    const rows = this.versionItem.containerSplit || [];
    const qty = this.splitTotalQty() || 1;
    this.versionItem.noOfUnits = qty;
    this.versionItem.buyingAmount  = rows.reduce((s: number, r: any) => s + (+r.buyingAmount  || 0), 0);
    this.versionItem.sellingAmount = rows.reduce((s: number, r: any) => s + (+r.sellingAmount || 0), 0);
    this.versionItem.buyingRate  = +(this.versionItem.buyingAmount  / qty).toFixed(2);
    this.versionItem.sellingRate = +(this.versionItem.sellingAmount / qty).toFixed(2);
    this.recalcItem();
    $('#containerSplitModal').modal('hide');
  }

  numberToWords(n: number): string {
    if (!n) return 'ZERO';
    const a = ['','ONE','TWO','THREE','FOUR','FIVE','SIX','SEVEN','EIGHT','NINE','TEN','ELEVEN','TWELVE',
      'THIRTEEN','FOURTEEN','FIFTEEN','SIXTEEN','SEVENTEEN','EIGHTEEN','NINETEEN'];
    const b = ['','','TWENTY','THIRTY','FORTY','FIFTY','SIXTY','SEVENTY','EIGHTY','NINETY'];
    const two = (x: number): string => x < 20 ? a[x] : b[Math.floor(x/10)] + (x%10 ? ' ' + a[x%10] : '');
    const three = (x: number): string => {
      const h = Math.floor(x/100), r = x%100;
      return (h ? a[h] + ' HUNDRED' + (r ? ' AND ' : '') : '') + (r ? two(r) : '');
    };
    let out = '', crore = Math.floor(n/10000000); n %= 10000000;
    let lakh = Math.floor(n/100000); n %= 100000;
    let thou = Math.floor(n/1000); n %= 1000;
    if (crore) out += three(crore) + ' CRORE ';
    if (lakh)  out += three(lakh)  + ' LAKH ';
    if (thou)  out += three(thou)  + ' THOUSAND ';
    if (n)     out += three(n);
    return out.trim();
  }

  // ===================== PROGRESS UPDATES =====================

  loadProgressUpdates(quotationId: any) {
    this.api.post('quotation/getUpdates', { quotationId }).subscribe({
      next: (res: any) => { this.progressUpdates = res?.data || []; },
      error: (err: any) => this.api.exceptionHandling(err)
    });
  }
  openFollowUp(existing?: any) {
    this.followUp.reset();
    if (existing) this.followUp.patchValue({ ...existing });
    this.followUp.patchValue({ quotationId: this.currentQuotationId });
    $('#callActivityModal').modal('show');
  }
  closeFollowUp() { $('#callActivityModal').modal('hide'); this.followUp.reset(); }
  saveFollowUp() {
    const v = this.followUp.getRawValue();
    if (!v.followType || !v.contactPerson || !v.visitDate || !v.callActivity) { this.api.solidErrorMessage('Please fill all required fields (*)'); return; }
    if (!v.quotationId) { this.api.solidErrorMessage('Save the quotation first.'); return; }
    const isUpdate = !!v.id;
    const url = isUpdate ? 'quotation/updateFollowUp' : 'quotation/addFollowUp';
    this.api.post(url, v).subscribe({
      next: () => {
        this.api.successMessage(isUpdate ? 'Updated Successfully..!' : 'Saved Successfully..!');
        this.closeFollowUp();
        this.loadProgressUpdates(this.currentQuotationId);
      },
      error: (err: any) => this.api.exceptionHandling(err)
    });
  }

  // ===================== ATTACHMENTS =====================

  loadAttachments(quotationId: any) {
    this.api.post('quotation/getAttachments', { quotationId }).subscribe({
      next: (res: any) => { this.attachments = res?.data || []; },
      error: (err: any) => this.api.exceptionHandling(err)
    });
  }
  onAttachmentChange(event: any) { this.pendingAttachment = event.target.files?.[0] || null; }
  uploadAttachment() {
    if (!this.pendingAttachment) return;
    if (!this.currentQuotationId) { this.api.solidErrorMessage('Save the quotation first, then upload attachments.'); return; }
    const fd = new FormData();
    fd.append('quotationId', this.currentQuotationId);
    fd.append('file', this.pendingAttachment, this.pendingAttachment.name);
    this.api.post('quotation/uploadAttachment', fd).subscribe({
      next: () => { this.pendingAttachment = null; this.loadAttachments(this.currentQuotationId); },
      error: (err: any) => this.api.exceptionHandling(err)
    });
  }
  deleteAttachment(id: any) {
    this.api.post('quotation/deleteAttachment', { id }).subscribe({
      next: () => this.loadAttachments(this.currentQuotationId),
      error: (err: any) => this.api.exceptionHandling(err)
    });
  }

  // ===================== PAGINATION =====================

  getTotalPages(): number { return Math.ceil((+this.config.totalItems || 0) / (+this.config.limit || 10)); }
  getPages(): number[] { return Array.from({ length: this.getTotalPages() }, (_, i) => i + 1); }
  pageChanged(page: number) {
    if (page < 1 || page > this.getTotalPages()) return;
    this.config.currentPage = page; this.loadQuotations(true);
  }

  // ===================== DELETE =====================

  deleteQuotation(id: any) { this.deleteId = id; $('#modaldemo1').modal('show'); }
  cancelDelete() { $('#modaldemo1').modal('hide'); this.deleteId = null; }
  confirmDelete() {
    if (!this.deleteId) return;
    this.api.post('quotation/update', { id: this.deleteId, status: 2 }).subscribe({
      next: () => {
        $('#modaldemo1').modal('hide');
        this.api.successMessage('Moved to Recycle Bin!');
        this.deleteId = null; this.loadQuotations(false);
      },
      error: (err: any) => this.api.exceptionHandling(err)
    });
  }


  loadChargeTypes() {
  // same charge type list as Export / Import Booking and Contracts (contract rates match by charge name)
  this.api.post('expChargeType/getChargeTypes', {}).subscribe({
    next: (res: any) => { this.chargeTypes = res?.data || []; },
    error: (err: any) => this.api.exceptionHandling(err)
  });
}

openChargeType() {
    this.ctGstAuto = false;
  this.initChargeTypeForm();
  // prefill charge name/description from what's typed in the item
  this.chargeTypeForm.patchValue({
    chargeName: this.versionItem.chargeType || '',
    chargeDescription: this.versionItem.chargeDescription || '',
    shipmentType: this.quotation.value.shipmentType || '',
  });
  $('#chargeTypeModal').modal('show');
}

saveChargeType() {
  const f = this.chargeTypeForm.getRawValue();
  const name = `${f.chargeName || ''}`.trim().toUpperCase();
  if (!name) { this.api.solidErrorMessage('Charge Name is required'); return; }
  if (this.chargeTypes.some((t: any) => `${t.chargeName}`.toUpperCase() === name)) { this.api.solidErrorMessage('Charge type already exists'); return; }
  // saved in the Export charge type master (the list bookings and contracts use)
  const st = f.shipmentType || this.quotation.value.shipmentType;
  const body = {
    ...f, id: undefined, chargeName: name,
    chargeDescription: f.chargeDescription || name, chargeCode: f.chargeCode || name, accountingName: f.accountingName || name,
    mode: f.mode || 'DIRECT INCOMES', isActive: f.isActive || 'ACTIVE',
    shipmentTypes: st ? [st] : ['EXP_SEA_FCL', 'EXP_SEA_LCL', 'EXP_AIR', 'EXP_OTHERS', 'IMP_SEA_FCL', 'IMP_SEA_LCL', 'IMP_AIR', 'IMP_OTHERS'],
    serviceAccountingCode: f.serviceAccountingCode || '996719',
    gstPercent: f.gstApplicable ? f.gstPercent : '',
  };
  this.api.post('expChargeType/create', body).subscribe({
    next: (res: any) => {
      if (res?.status !== 1) { this.api.solidErrorMessage(res?.message || 'Failed to add charge type'); return; }
      this.api.successMessage('Charge type saved..!');
      $('#chargeTypeModal').modal('hide');
      const created = res.data;
      this.chargeTypes = [...this.chargeTypes, created].sort((a: any, b: any) => `${a.chargeName}`.localeCompare(`${b.chargeName}`));
      if (created?.chargeName) this.onChargeTypeSelect(created.chargeName);   // auto-select it in the item
    },
    error: (err: any) => this.api.solidErrorMessage(err?.error?.message || 'Failed to add charge type')
  });
}



/** keeps an older charge name (not in the charge type list) visible in the dropdown */
isKnownChargeType(name: string) { return (this.chargeTypes || []).some((t: any) => t.chargeName === name); }

/** picked by charge name (the dropdown) — an id still works for older callers */
onChargeTypeSelect(nameOrId: any) {
  const ct = (this.chargeTypes || []).find((t: any) => t.chargeName === nameOrId)
          || (this.chargeTypes || []).find((t: any) => String(t.id) === String(nameOrId));
  if (!ct) { this.versionItem.chargeType = nameOrId || ''; this.versionItem.chargeTypeId = ''; return; }

  this.versionItem.chargeTypeId = ct.id;
  this.versionItem.chargeType   = ct.chargeName;   // keep name for the grid + print

  if (ct.chargeDescription) this.versionItem.chargeDescription = ct.chargeDescription;

  this.versionItem.gst    = !!ct.gstApplicable;
  this.versionItem.gstPer = ct.gstApplicable ? (+ct.gstPercent || 0) : 0;

  if (ct.defaultRate && !(+this.versionItem.sellingRate)) this.versionItem.sellingRate = +ct.defaultRate;
  this.recalcItem();
  // the company's contract for this charge type (Export → Contract / Import → Contract IMP) wins
  this.applyContractRate(this.versionItem, +ct.defaultRate || 0);
}

// ---------- contract rates: picked charge type + quotation company → contracted rate ----------
private _contractRates?: ContractRates;
  get contractRates(): ContractRates { return this._contractRates ??= new ContractRates(this.api); }   // made on first use (api is ready by then)
contractNote = contractNote;
discountPct = discountPct;
contractChecking = false;

async applyContractRate(item: any, stdRate: number) {
  const q = this.quotation.value;
  const name = item?.chargeType;
  if (!name || !q.company) return;
  this.contractChecking = true;
  const l = await this.contractRates.find({
    company: q.company, shipmentType: q.shipmentType, originPort: q.originPort, destinationPort: q.destinationPort,
    date: this.version.value.versionDate || new Date().toISOString().slice(0, 10),
  }, name, item.containerType || '');
  this.contractChecking = false;
  if (item !== this.versionItem || item.chargeType !== name) return;       // changed while reading
  if (!l) {
    if (item.contractNo && item.contractRate) { const std = item.stdRate; unmarkLine(item); if (std) item.sellingRate = +std; this.recalcItem(); }
    return;
  }
  markLine(item, l, +l.sellingRate || 0, stdRate);
  item.contractBuyRate = +l.buyingRate || 0;
  if (+l.sellingRate) item.sellingRate = +l.sellingRate;
  if (+l.buyingRate) item.buyingRate = +l.buyingRate;
  item.currency = `${l.currency || item.currency || 'INR'}`.toUpperCase();
  if (item.currency === 'INR') item.exRate = 1;
  if (l.unit) item.unit = l.unit;
  if (l.containerType && !item.containerType) item.containerType = l.containerType;
  if (l.categoryType && !item.categoryType) item.categoryType = l.categoryType;
  item.gst = !!l.gst;
  item.gstPer = l.gst ? (+l.gstPer || 0) : 0;
  this.recalcItem();
}

/** the selling rate was typed over the contract rate */
contractEdited(item: any): boolean { return !!item?.contractNo && !!item.contractRate && +item.sellingRate !== +item.contractRate; }


// onChargeTypeSelect() {
//   const ct = (this.chargeTypes || []).find((t: any) => t.chargeName === this.versionItem.chargeType);
//   if (!ct) return;
//     console.log('this.versionItem =', this.versionItem);
//     console.log('selected charge type =', ct);   // check gstApplicable + gstPercent here


//   if (ct.chargeDescription) this.versionItem.chargeDescription = ct.chargeDescription;

//   // auto GST from the charge type
//   this.versionItem.gst    = !!ct.gstApplicable;                                   // ticks the GST box
//   this.versionItem.gstPer = ct.gstApplicable ? (+ct.gstPercent || 0) : 0;         // fills GST Per

//   if (ct.defaultRate && !(+this.versionItem.sellingRate)) this.versionItem.sellingRate = +ct.defaultRate;
//   this.recalcItem();   // recomputes the GST amount
// }



  // ===================== SELECTION / BULK DELETE =====================

  toggleOne(id: number, ev: any) { ev?.target?.checked ? this.selectedIds.add(Number(id)) : this.selectedIds.delete(Number(id)); }
  toggleAll(ev: any) { if (!ev?.target?.checked) { this.selectedIds.clear(); return; } this.quotations.forEach((x: any) => this.selectedIds.add(Number(x.id))); }
  isAllSelected(): boolean { if (!this.quotations?.length) return false; return this.quotations.every((x: any) => this.selectedIds.has(Number(x.id))); }
  openDeleteSelected() { if (!this.selectedIds.size) return; this.deleteIds = Array.from(this.selectedIds); $('#bulkDeleteModal').modal('show'); }
  cancelBulkDelete() { $('#bulkDeleteModal').modal('hide'); this.deleteIds = []; }
  confirmBulkDelete() {
    if (!this.deleteIds.length) return;
    this.api.post('quotation/bulkUpdate', { ids: this.deleteIds, status: 2 }).subscribe({
      next: () => {
        $('#bulkDeleteModal').modal('hide');
        this.api.successMessage('Moved to Recycle Bin!');
        this.selectedIds.clear(); this.deleteIds = []; this.loadQuotations(false);
      },
      error: (err: any) => this.api.exceptionHandling(err)
    });
  }

  // ===================== MOBILE / AUTOFILL =====================

  getFullMobileNumber(): string {
    return this.itiInstance ? this.itiInstance.getNumber() : this.quotation.value.mobile;
  }

  searchEnquiry(field: 'company' | 'email' | 'mobile', event: any) {
    const value = (event.target.value || '').trim();
    if (value.length <= 3) return;
    const payload: any = {};
    payload[field] = value;
    this.api.post('get-enquiry', payload).subscribe({
      next: (res: any) => {
        const data = res?.data;
        if (!data) return;
        this.quotation.patchValue(data);
        if (data.mobile && this.itiInstance) {
          this.itiInstance.setNumber(data.mobile);
          this.quotation.patchValue({ mobile: this.itiInstance.getNumber() || data.mobile });
        }
        this.api.successMessage('Auto-filled from previous record');
      },
      error: (err: any) => this.api.exceptionHandling(err)
    });
  }

  // ===================== SELECT2 =====================

  private ensureSelect2(): Promise<void> {
    return new Promise<void>((resolve) => {
      if ($ && $.fn && typeof $.fn.select2 === 'function') return resolve();
      if (!document.getElementById('select2-css')) {
        const link = document.createElement('link');
        link.id = 'select2-css'; link.rel = 'stylesheet';
        link.href = 'https://cdn.jsdelivr.net/npm/select2@4.1.0-rc.0/dist/css/select2.min.css';
        document.head.appendChild(link);
      }
      const existing = document.getElementById('select2-js') as HTMLScriptElement | null;
      if (existing) { existing.addEventListener('load', () => resolve()); return; }
      const s = document.createElement('script');
      s.id = 'select2-js';
      s.src = 'https://cdn.jsdelivr.net/npm/select2@4.1.0-rc.0/dist/js/select2.min.js';
      s.onload = () => resolve();
      s.onerror = () => resolve();
      document.body.appendChild(s);
    });
  }

  /**
   * open the select2 list inside the field's own box (not the whole popup), so it drops down right
   * under the field and scrolls with the popup — same fix as the Enquiry page
   */
  private select2Parent(el: any) {
    const box = el.parent();
    box.css('position', 'relative');
    return box;
  }

  private initSelect2(ref: ElementRef, control: string, value: any) {
    if (!ref?.nativeElement) return;
    const el = $(ref.nativeElement);
    if (el.hasClass('select2-hidden-accessible')) el.select2('destroy');
    el.select2({ width: '100%', placeholder: '---SELECT---', dropdownParent: this.select2Parent(el), closeOnSelect: false });
    let v = value;
    if (typeof v === 'string') { try { v = JSON.parse(v); } catch { v = v ? [v] : []; } }
    v = Array.isArray(v) ? v : [];
    el.val(v).trigger('change');
    this.quotation.patchValue({ [control]: v });
    el.off('change.sync').on('change.sync', () => this.quotation.patchValue({ [control]: el.val() || [] }));
  }

  private initSelect2Single(ref: ElementRef, control: string, value: any) {
    if (!ref?.nativeElement) return;
    const el = $(ref.nativeElement);
    if (el.hasClass('select2-hidden-accessible')) el.select2('destroy');
    el.select2({ width: '100%', placeholder: '---SELECT---', dropdownParent: this.select2Parent(el), allowClear: true });
    el.val(value || '').trigger('change');
    this.quotation.patchValue({ [control]: value || '' });
    el.off('change.sync').on('change.sync', () => this.quotation.patchValue({ [control]: el.val() || '' }));
  }

  private async setupMultiSelects(preset?: any) {
    await this.ensureSelect2();
    if (typeof $.fn?.select2 !== 'function') return;
    setTimeout(() => {
      this.initSelect2(this.applicableSelectRef, 'applicableTo', preset?.applicableTo || []);
      this.initSelect2Single(this.packageSelectRef, 'packageDetails', preset?.packageDetails || '');
    }, 0);
  }

  private destroyMultiSelects() {
    [this.applicableSelectRef, this.packageSelectRef].forEach((ref) => {
      const el = ref?.nativeElement && $(ref.nativeElement);
      if (el && el.hasClass('select2-hidden-accessible')) el.select2('destroy');
    });
  }



 needsExRate(c: any): boolean {
  const cur = (c.currency || '').toUpperCase();
  const ex  = +c.exRate || 0;
  return cur !== 'INR' && (ex === 0 || ex === 1);   // non-INR must have a real rate
}



  // company header — edit these to your firm's details
private company = {
  name: 'SHIPPING SERVICE PRIVATE LIMITED',
  addr: ' S-16, 15th, Main Rd, Guindy Industrial Estate, SIDCO Industrial Estate, Guindy, Chennai, Greater Chennai, Tamil Nadu 600032, INDIA.',
  logo: 'assets/images/brand-logos/brand-logo.webp', // optional: 'assets/media/logo.png'
};

// default T&C — always printed
private defaultTerms: string[] = [
  'Above quote does not include detention and demurrage.',
  'CFS / Liner / Freight forwarder Charges at actual / AAI / Airlines.',
  'If any other charges / levies will be at your Cost with prior information.',
  'The above said charges are on per container / shipment / invoice basis whichever is higher.',
  'A joint survey shall be arranged at the time of dispute with the Liners (container damage or any others) if and when applicable.',
  'De-stuffing of cargo / any other special handling will be actual with prior information.',
  'Loading and Unloading charges if any will be at actual.',
  'All Carriers have "Limited Liability" of cargo. It is highly recommended that cargo insurance be obtained to ensure your product is fully covered.',
];

printVersion() {
  const q = this.quotation.value;
  const v = this.version.value;
  const d = (x: any) => x ? new Date(x).toLocaleDateString('en-GB') : 'N/A';
  const money = (n: any) => (+n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const exRate = this.versionCharges[0]?.exRate || 1;

  // charge rows
  let sumAmount = 0, sumTotal = 0;
  const rows = this.versionCharges.map((c, i) => {
    const total = (+c.sellingAmount || 0) + (+c.gstAmount || 0);
    sumAmount += (+c.sellingAmount || 0);
    sumTotal  += total;
    return `
      <tr>
        <td class="c">${i + 1}</td>
        <td>${c.chargeType || c.categoryType || ''}</td>
        <td class="c">${c.noOfUnits || ''}</td>
        <td class="c">${c.unit || ''}</td>
        <td class="c">${c.currency || ''}</td>
        <td class="r">${money(c.sellingRate)}</td>
        <td class="r">${money(c.sellingAmount)}</td>
        <td class="r">${(+c.gstPer || 0).toFixed(2)}</td>
        <td class="r">${money(total)}</td>
        <td>${c.remarks || ''}</td>
      </tr>`;
  }).join('');

  // terms: default list + extra terms from the quotation (split by comma)
  const extra = (q.termsConditions || '')
    .split(',')
    .map((t: string) => t.trim())
    .filter((t: string) => t.length);
  const allTerms = [...this.defaultTerms, ...extra];
  const termsHtml = allTerms.map((t, i) => `<li>${t}</li>`).join('');

  const html = `
  <html><head><title>QUOTATION_${q.quotationNo || ''}</title>
  <style>
    *{box-sizing:border-box;} body{font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#111;padding:20px;}
    .hdr{text-align:center;border-bottom:2px solid #000;padding-bottom:6px;margin-bottom:6px;}
    .hdr .co{font-size:18px;font-weight:bold;letter-spacing:.5px;}
    .hdr .ad{font-size:10px;margin-top:2px;}
    .title{text-align:center;font-size:15px;font-weight:bold;letter-spacing:2px;margin:8px 0;}
    .meta{width:100%;font-size:12px;margin-bottom:6px;}
    .meta td{padding:2px 4px;} .b{font-weight:bold;}
    table.box{width:100%;border-collapse:collapse;}
    table.box td,table.box th{border:1px solid #000;padding:4px 6px;font-size:11px;}
    .lbl{font-weight:bold;background:#f4f4f4;width:14%;}
    .ex{margin:8px 0 2px;font-weight:bold;}
    table.charges{width:100%;border-collapse:collapse;margin-top:2px;}
    table.charges th,table.charges td{border:1px solid #000;padding:4px 6px;font-size:11px;}
    table.charges th{background:#f0f0f0;}
    .r{text-align:right;} .c{text-align:center;}
    .tc{margin-top:14px;} .tc h4{margin:0 0 4px;} .tc ol{margin:0;padding-left:18px;} .tc li{margin-bottom:2px;font-size:10.5px;}
    .words{border:1px solid #000;padding:5px 8px;font-weight:bold;font-size:11px;}
    @media print{ body{padding:0;} }
  </style></head><body>

    <div class="hdr">
      
    <div class="main-sidebar-header">
    <a routerlink="/home" class="header-logo" ng-reflect-router-link="/home" href="/home">
      <img width="200" src="assets/images/brand-logos/brand-logo.webp" alt="logo" class="desktop-logo">
    </a>
    </div>

      <div class="co">${this.company.name}</div>
      <div class="ad">${this.company.addr}</div>
    </div>

    <div class="title">QUOTATION</div>

    <table class="meta">
      <tr>
        <td><span class="b">QUOTE REFERENCE NO :</span> ${q.quotationRef || q.quotationNo || ''}</td>
        <td style="text-align:right;"><span class="b">DATE :</span> ${d(v.versionDate || q.quotationDate)}</td>
      </tr>
      <tr>
        <td><span class="b">YOUR REFERENCE NO :</span> ${q.partyRef || 'N/A'}</td>
        <td style="text-align:right;"><span class="b">SALES CONTACT :</span> ${q.salesContact || ''}</td>
      </tr>
    </table>

    <table class="box">
      <tr><td class="lbl">COMPANY</td><td colspan="3">${q.company || ''}</td></tr>
      <tr><td class="lbl">TERMS</td><td>${q.shipmentTerm || ''}</td><td class="lbl">COMMODITY</td><td>${q.cargoType || ''}</td></tr>
      <tr><td class="lbl">WEIGHT/VOLUME</td><td>${q.grossWt || q.volumeCbm || ''}</td><td class="lbl">POL</td><td>${q.originPort || ''}</td></tr>
      <tr><td class="lbl">MODE</td><td>${q.shipmentType || ''}</td><td class="lbl">POD</td><td>${q.destinationPort || ''}</td></tr>
      <tr><td class="lbl">PICK UP LOCATION</td><td>${q.pickupLocation || 'N/A'}</td><td class="lbl">DROP LOCATION</td><td>${q.deliveryLocation || 'N/A'}</td></tr>
    </table>

    <div class="ex">Ex.Rate : ${exRate}</div>

    <table class="charges">
      <thead><tr>
        <th>SL.NO</th><th>Charge Type</th><th>Qty</th><th>Unit</th><th>Curr.</th>
        <th>Rate</th><th>Amount</th><th>Tax %</th><th>Total</th><th>Remarks</th>
      </tr></thead>
      <tbody>
        ${rows || '<tr><td colspan="10" class="c">No charges</td></tr>'}
        <tr>
          <td colspan="6" class="r b">TOTAL</td>
          <td class="r b">${money(sumAmount)}</td>
          <td></td>
          <td class="r b">${money(sumTotal)}</td>
          <td></td>
        </tr>
        <tr>
          <td colspan="8" class="r b">ESTIMATED TOTAL</td>
          <td class="r b">${money(v.grossTotal)}</td>
          <td></td>
        </tr>
      </tbody>
    </table>

    <div class="words" style="margin-top:6px;">TOTAL IN WORDS : ${v.amountInWords || ''}</div>

    <div class="tc">
      <h4>Terms &amp; Conditions</h4>
      <ol>${termsHtml}</ol>
    </div>

  </body></html>`;

  const w = window.open('', '_blank', 'width=950,height=700');
  if (!w) { this.api.solidErrorMessage('Popup blocked — allow popups to print'); return; }
  w.document.write(html);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 350);
}




//   printVersion() {
//   const q = this.quotation.value;
//   const v = this.version.value;
//   const d = (x: any) => x ? new Date(x).toLocaleDateString('en-GB') : '';
//   const money = (n: any) => (+n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

//   const rows = this.versionCharges.map((c, i) => `
//     <tr>
//       <td>${i + 1}</td>
//       <td>${c.categoryType || ''}</td>
//       <td>${c.chargeDescription || ''}</td>
//       <td class="c">${c.currency || ''}</td>
//       <td class="r">${c.exRate || ''}</td>
//       <td class="c">${c.unit || ''}</td>
//       <td class="r">${c.noOfUnits || ''}</td>
//       <td class="r">${money(c.sellingRate)}</td>
//       <td class="r">${money(c.sellingAmount)}</td>
//       <td class="r">${money(c.gstAmount)}</td>
//     </tr>`).join('');

//   const html = `
//   <html><head><title>Quotation ${q.quotationNo || ''} - ${v.versionNo || ''}</title>
//   <style>
//     body{font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#222;padding:24px;}
//     h2{margin:0 0 4px;} .muted{color:#666;}
//     .head{display:flex;justify-content:space-between;border-bottom:2px solid #333;padding-bottom:8px;margin-bottom:12px;}
//     .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:4px 16px;margin:10px 0 16px;}
//     .grid div span{color:#666;display:block;font-size:10px;text-transform:uppercase;}
//     table{width:100%;border-collapse:collapse;margin-top:8px;}
//     th,td{border:1px solid #999;padding:5px 7px;font-size:11px;}
//     th{background:#eef;text-align:left;} .r{text-align:right;} .c{text-align:center;}
//     tfoot td{font-weight:bold;background:#f6f6f6;}
//     .totals{margin-top:12px;width:320px;margin-left:auto;}
//     .totals td{border:none;padding:3px 6px;} .totals .r{text-align:right;}
//     .words{margin-top:10px;font-style:italic;} .sign{margin-top:48px;display:flex;justify-content:space-between;}
//   </style></head><body>
//     <div class="head">
//       <div><h2>QUOTATION</h2><div class="muted">${q.quotationNo || ''} &nbsp;·&nbsp; ${v.printFormat || ''}</div></div>
//       <div style="text-align:right;">
//         <div><strong>Version:</strong> ${v.versionNo || ''}</div>
//         <div><strong>Date:</strong> ${d(v.versionDate)}</div>
//         <div><strong>Valid Till:</strong> ${d(v.validityDate)}</div>
//         <div><strong>Status:</strong> ${v.versionStatus || ''}</div>
//       </div>
//     </div>

//     <div class="grid">
//       <div><span>Company</span>${q.company || ''}</div>
//       <div><span>Contact</span>${q.contactName || ''}</div>
//       <div><span>Sales Contact</span>${q.salesContact || ''}</div>
//       <div><span>Shipment Type</span>${q.shipmentType || ''}</div>
//       <div><span>Origin</span>${q.originPort || ''}</div>
//       <div><span>Destination</span>${q.destinationPort || ''}</div>
//       <div><span>Shipment Term</span>${q.shipmentTerm || ''}</div>
//       <div><span>Cargo Type</span>${q.cargoType || ''}</div>
//     </div>

//     <table>
//       <thead><tr>
//         <th>#</th><th>Category</th><th>Charge Description</th><th>Curr</th><th>Ex.Rate</th>
//         <th>Unit</th><th>Units</th><th>Rate</th><th>Amount</th><th>GST</th>
//       </tr></thead>
//       <tbody>${rows || '<tr><td colspan="10" style="text-align:center;">No charges</td></tr>'}</tbody>
//     </table>

//     <table class="totals">
//       <tr><td>Net Total</td><td class="r">${money(v.netTotal)}</td></tr>
//       <tr><td>GST Total</td><td class="r">${money(v.gstTotal)}</td></tr>
//       <tr><td><strong>Gross Total</strong></td><td class="r"><strong>${money(v.grossTotal)}</strong></td></tr>
//     </table>
//     <div class="words"><strong>In Words:</strong> ${v.amountInWords || ''}</div>

//     ${v.remark ? `<div style="margin-top:10px;"><strong>Remarks:</strong> ${v.remark}</div>` : ''}

//     <div class="sign">
//       <div>Prepared By: ${v.createdBy || ''}</div>
//       <div>Approved By: ${v.approvedBy || ''}</div>
//     </div>
//   </body></html>`;

//   const w = window.open('', '_blank', 'width=900,height=650');
//   if (!w) { this.api.solidErrorMessage('Popup blocked — allow popups to print'); return; }
//   w.document.write(html);
//   w.document.close();
//   w.focus();
//   setTimeout(() => { w.print(); }, 300);
// }



}