import { CommonModule } from '@angular/common';
import { Component, OnInit, OnDestroy, ViewChild, ElementRef } from '@angular/core';
import { FormGroup, FormControl, ReactiveFormsModule, FormsModule } from '@angular/forms';

import { ApiService } from '../../../services/api/api.service';
import { PortPickerComponent } from '../../../components/port-picker/port-picker.component';
import { Router } from '@angular/router';

declare var $: any;
declare var intlTelInput: any;   // ← add this
import * as XLSX from 'xlsx';

@Component({
  selector: 'app-enquiry',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule, PortPickerComponent],
  templateUrl: './enquiry.component.html',
  styleUrl: './enquiry.component.scss'
})
export class EnquiryComponent implements OnInit, OnDestroy {

    @ViewChild('mobileInput') mobileInputRef!: ElementRef<HTMLInputElement>;
    @ViewChild('applicableSelect') applicableSelectRef!: ElementRef;
    @ViewChild('packageSelect') packageSelectRef!: ElementRef;

    private itiInstance: any = null;

  private searchTimer: any = null;
  private delay = 400;

  enquiry: FormGroup = new FormGroup({});
  followUp: FormGroup = new FormGroup({});

  enquiries: any[] = [];
  config: any = {};

  deleteId: any = null;
  selectedIds: Set<number> = new Set<number>();
  deleteIds: number[] = [];

  isLoading = true;
  isUploading = false;

  currentEnquiryId: any = null;
  progressUpdates: any[] = [];
  attachments: any[] = [];
  pendingAttachment: File | null = null;

  // Master dropdowns (from master/getMasters)
  cargoTypes: string[] = [];
shipmentTypes: string[] = [
  'EXP_SEA_FCL', 'EXP_SEA_LCL', 'EXP_AIR',
  'IMP_SEA_FCL', 'IMP_SEA_LCL', 'IMP_AIR',
  'EXP_OTHERS', 'IMP_OTHERS', 'IMP_EXBOND', 'IMP_BREAKBULK',
  'CROSSCOUNTRY_EXP_FCL', 'CROSSCOUNTRY_EXP_LCL', 'CROSSCOUNTRY_EXP_AIR',
  'CROSSCOUNTRY_IMP_FCL', 'CROSSCOUNTRY_IMP_LCL', 'CROSSCOUNTRY_IMP_AIR',
];
  packageTypes: string[] = [];
  shipmentTerms: string[] = [];
  templates: string[] = [];
  followTypes: string[] = [];
  salesContacts: string[] = [];

  applicableToOptions: string[] = ['Freight Forwarder', 'Customs Clearance Agent', 'Handling Agent', 'Liner Agent'];

  convertEnquiry : any = null;

  containers: any[] = [];
  containerTypes: string[] = ['20 GP', '40 GP', '20 HC', '40 HC', '20 FR', '40 FR', '20 OT', '40 OT', '20 REF', '40 REF', '45 FT', '20 TK', '40 TK', 'FLEXI TANK', 'ISO TANK', '20 HD'];
   packageDetailsList: string[] = [];   // loaded from masters

  wtUnits: string[] = ['KGS', 'LBS', 'TON'];
  currencies: string[] = ['INR', 'USD', 'EUR', 'GBP', 'AED'];
  orderByOptions = [
    { value: 'id', label: 'Created Date' },
    { value: 'company', label: 'Company' },
    { value: 'enquiryNo', label: 'Enquiry No' },
  ];

  // Add-master modal state
  masterType = '';
  masterLabel = '';
  masterName = '';

  constructor(private api: ApiService, private router: Router) {}

  ngOnInit(): void {
    this.config = {
      limit: 10, currentPage: 1, totalItems: 0,
      enquiryNo: '', company: '', contactName: '', shipmentType: '',
      originPort: '', destinationPort: '', enquiryProspect: '',
      quotationSent: '', template: '', status: 'null',
      dateFrom: '', dateTo: '', orderBy: 'id', sortingOrder: 'DESC'
    };
    this.initForm();
    this.initFollowUpForm();
    this.loadMasters();
    this.loadEnquiries(true);
  }

  ngAfterViewInit(): void {
  if (this.mobileInputRef?.nativeElement && typeof intlTelInput !== 'undefined') {
    this.itiInstance = intlTelInput(this.mobileInputRef.nativeElement, {
      initialCountry: 'in',
      separateDialCode: true,           // shows "+91" as a prefix (current prop name)
      utilsScript: 'assets/libs/intl-tel-input/build/js/utils.js',
    });

    // sync typed digits AND country changes back into the reactive form
    const syncMobile = () => {
      this.enquiry.patchValue({ phone : this.itiInstance.getNumber() || this.mobileInputRef.nativeElement.value });
    };
    this.mobileInputRef.nativeElement.addEventListener('input', syncMobile);
    this.mobileInputRef.nativeElement.addEventListener('countrychange', syncMobile);
  }
}




  ngOnDestroy(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
        this.itiInstance?.destroy();
  }


  isFcl(): boolean {
  return (this.enquiry.value.shipmentType || '').toUpperCase().includes('FCL');
}



openContainerModal() {
  if (!this.isFcl()) { this.api.solidErrorMessage('Container details apply to FCL shipments only'); return; }
  if (!this.containers.length) this.addContainerRow();
  $('#containerModal').modal('show');
}
addContainerRow() { this.containers.push({ noOfContainer: 1, containerType: '' }); }
removeContainerRow(i: number) { this.containers.splice(i, 1); this.syncContainerSummary(); }
saveContainers() { this.syncContainerSummary(); $('#containerModal').modal('hide'); }

syncContainerSummary() {
  const parts = this.containers
    .filter(c => c.containerType)
    .map(c => `${c.noOfContainer || 1}*${c.containerType}`);
  this.enquiry.patchValue({ noOfContainer: parts.join(', ') });
}

// called when shipment type changes — clears container/package when not FCL
onShipmentTypeChange() {
  const fcl = this.isFcl();
  const el = this.packageSelectRef?.nativeElement && $(this.packageSelectRef.nativeElement);
  if (el && el.hasClass('select2-hidden-accessible')) el.prop('disabled', !fcl).trigger('change.select2');
  if (!fcl) {
    this.containers = [];
    this.enquiry.patchValue({ noOfContainer: '', packageDetails: '' });
    if (el) el.val('').trigger('change');
  }
}



    // call this on save/submit to get the E.164 formatted number
  getFullMobileNumber(): string {
    return this.itiInstance ? this.itiInstance.getNumber() : this.enquiry.value.mobile;
  }


  loadMasters() {
    this.api.post('master/getMasters', {}).subscribe({
      next: (res: any) => {
        const d = res?.data || {};
        this.cargoTypes    = d.cargoTypes    || [];
        this.packageTypes  = d.packageTypes  || [];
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
    this.masterType = type;
    this.masterLabel = label;
    this.masterName = '';
    $('#addMasterModal').modal('show');
  }

  saveMasterOption() {
    const name = (this.masterName || '').trim();
    if (!name) { this.api.solidErrorMessage(`${this.masterLabel} name is required`); return; }
    this.api.post('master/addMaster', { type: this.masterType, name }).subscribe({
      next: () => {
        this.api.successMessage(`${this.masterLabel} added..!`);
        $('#addMasterModal').modal('hide');
        this.masterName = '';
        this.loadMasters();
      },
      error: (err: any) => {
        this.api.exceptionHandling(err);
        this.api.solidErrorMessage(err?.error?.message || 'Could not add option');
      }
    });
  }

  initForm() {
    this.enquiry = new FormGroup({
      id: new FormControl(''),
      // Company details
      customerType: new FormControl('EXISTING_COMPANY'),
      company: new FormControl(''),
      branch: new FormControl(''),
      contactName: new FormControl(''),
      designation: new FormControl(''),
      phone: new FormControl(''),
      landline: new FormControl(''),
      email: new FormControl(''),
      address: new FormControl(''),
      // Enquiry details
      enquiryNo: new FormControl(''),
      enquiryDate: new FormControl(''),
      responseCutoffDate: new FormControl(''),
      applicableTo: new FormControl([]),   // was new FormControl('')      
      enquiryProspect: new FormControl(''),
      salesContact: new FormControl(''),
      quotationSent: new FormControl(''),
      template: new FormControl(''),

      // Shipment details
      shipmentType: new FormControl(''),
      placeOfReceipt: new FormControl(''),

      originPort: new FormControl(''),
      destinationPort: new FormControl(''),
      placeOfDelivery: new FormControl(''),

      noOfContainer: new FormControl(''),   // summary like "1*20 GP, 2*40 HC"
      packageDetails: new FormControl(''),  // searchable dropdown value
      // containers are kept as a component array, not a form control


      cargoType: new FormControl(''),
      dgCargo: new FormControl(false),

      noOfPackages: new FormControl(''),
      packageType: new FormControl(''),
      shipmentTerm: new FormControl(''),
      wtUnit: new FormControl('KGS'),
      netWt: new FormControl(''),
      grossWt: new FormControl(''),
      chargeWt: new FormControl(''),
      invoiceValue: new FormControl(''),
      invoiceCurrency: new FormControl(''),
      pickupLocation: new FormControl(''),
      deliveryLocation: new FormControl(''),
      description: new FormControl(''),
      remarks: new FormControl(''),
      // Media / audit
      businessCard: new FormControl(''),
      path: new FormControl(''),
      status: new FormControl(1),
    });
  }

  initFollowUpForm() {
    this.followUp = new FormGroup({
      id: new FormControl(''),
      enquiryId: new FormControl(''),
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

  // ===================== ENQUIRY CRUD =====================

  loadEnquiries(showLoader: boolean) {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      if (showLoader) this.isLoading = true;
      const limit = +this.config.limit || 10;
      const offset = (+this.config.currentPage - 1) * limit;

      const payload: any = { limit, offset, orderBy: this.config.orderBy, sortingOrder: this.config.sortingOrder };
      if (this.config.enquiryNo?.trim())       payload.enquiryNo       = this.config.enquiryNo.trim();
      if (this.config.company?.trim())         payload.company         = this.config.company.trim();
      if (this.config.contactName?.trim())     payload.contactName     = this.config.contactName.trim();
      if (this.config.shipmentType)            payload.shipmentType    = this.config.shipmentType;
      if (this.config.originPort?.trim())      payload.originPort      = this.config.originPort.trim();
      if (this.config.destinationPort?.trim()) payload.destinationPort = this.config.destinationPort.trim();
      if (this.config.enquiryProspect)         payload.enquiryProspect = this.config.enquiryProspect;
      if (this.config.quotationSent)           payload.quotationSent   = this.config.quotationSent;
      if (this.config.template)                payload.template        = this.config.template;
      if (this.config.dateFrom)                payload.dateFrom        = this.config.dateFrom;
      if (this.config.dateTo)                  payload.dateTo          = this.config.dateTo;
      if (this.config.status !== 'null' && this.config.status !== null && this.config.status !== undefined) {
        payload.status = Number(this.config.status);
      }

      this.api.post('enquiry/getEnquiries', payload).subscribe({
        next: (res: any) => {
          this.enquiries = (res?.data || []).filter((x: any) => x.status == 0 || x.status == 1 || x.status == 3);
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
      enquiryNo: '', company: '', contactName: '', shipmentType: '',
      originPort: '', destinationPort: '', enquiryProspect: '',
      quotationSent: '', template: '', status: 'null',
      dateFrom: '', dateTo: '', orderBy: 'id', sortingOrder: 'DESC',
      currentPage: 1
    };
    this.loadEnquiries(true);
  }



  openEnquiry() {
  this.enquiry.reset();
  this.enquiry.patchValue({ status: 1, customerType: 'EXISTING_COMPANY', wtUnit: 'KGS', dgCargo: false, applicableTo: [] });
  this.currentEnquiryId = null;
  this.progressUpdates = []; this.attachments = []; this.pendingAttachment = null; this.pendingAttachments = [];
  this.containers = [];

  $('#enquiryModal').modal('show');
  setTimeout(() => this.itiInstance?.setNumber(''), 200);
  this.setupMultiSelects();                    // ← add
}

editEnquiry(data: any) {
  this.enquiry.patchValue({ ...data });
  // normalize applicableTo to array
  let a = (data as any).applicableTo;
  if (typeof a === 'string') { try { a = JSON.parse(a); } catch { a = a ? [a] : []; } }
  this.enquiry.patchValue({ applicableTo: Array.isArray(a) ? a : [] });

  this.currentEnquiryId = data.id;
  this.loadProgressUpdates(data.id);
  this.loadAttachments(data.id);


  let c = data.containers;
if (typeof c === 'string') { try { c = JSON.parse(c); } catch { c = []; } }
this.containers = Array.isArray(c) ? [...c] : [];

// only rebuild the summary if there are rows, otherwise keep the DB value
if (this.containers.length) this.syncContainerSummary();


//   // editEnquiry: after patchValue
// this.containers = Array.isArray(data.containers) ? [...data.containers] : [];
// this.syncContainerSummary();


  $('#enquiryModal').modal('show');
  setTimeout(() => {
    if (this.itiInstance && data.phone) {
      this.itiInstance.setNumber(data.phone);
      this.enquiry.patchValue({ phone: this.itiInstance.getNumber() });
    } else if (this.itiInstance) { this.itiInstance.setNumber(''); }
  }, 200);
  this.setupMultiSelects(this.enquiry.value);  // ← add (uses normalized array)
}

closeEnquiry() {
  this.destroyMultiSelects();                  // ← add
  $('#enquiryModal').modal('hide');
  this.enquiry.reset();
  this.currentEnquiryId = null;
  this.progressUpdates = []; this.attachments = []; this.pendingAttachment = null; this.pendingAttachments = [];
}



//   openEnquiry() {
//     this.enquiry.reset();
//     this.enquiry.patchValue({ status: 1, customerType: 'EXISTING_COMPANY', wtUnit: 'KGS', dgCargo: false });
//     this.currentEnquiryId = null;
//     this.progressUpdates = [];
//     this.attachments = [];
//     this.pendingAttachment = null;
//     $('#enquiryModal').modal('show');
//     setTimeout(() => this.itiInstance?.setNumber(''), 200);   // ← add
//       this.setupMultiSelects();                    // ← add


//   }

//   editEnquiry(data: any) {
//   this.enquiry.patchValue({ ...data });   // form now has data.phone
//   this.currentEnquiryId = data.id;
//   this.loadProgressUpdates(data.id);
//   this.loadAttachments(data.id);
//   $('#enquiryModal').modal('show');

//   // push the saved number INTO the widget after the modal is visible
//   setTimeout(() => {
//     if (this.itiInstance && data.phone) {
//       this.itiInstance.setNumber(data.phone);           // fills flag + digits
//       this.enquiry.patchValue({ phone: this.itiInstance.getNumber() });  // normalize back
//     } else if (this.itiInstance) {
//       this.itiInstance.setNumber('');                   // clear for blank
//     }
//   }, 200);
// }


  // editEnquiry(data: any) {
  //   this.enquiry.patchValue({ ...data });

  //   // sync typed digits AND country changes back into the reactive form
  //   this.enquiry.patchValue({ phone : this.itiInstance.getNumber() || this.mobileInputRef.nativeElement.value });

  //   this.currentEnquiryId = data.id;
  //   this.loadProgressUpdates(data.id);
  //   this.loadAttachments(data.id);
  //   $('#enquiryModal').modal('show');
  // }

  // closeEnquiry() {
  //   $('#enquiryModal').modal('hide');
  //   this.enquiry.reset();
  //   this.currentEnquiryId = null;
  //   this.progressUpdates = [];
  //   this.attachments = [];
  //   this.pendingAttachment = null;
  // }

  upsertEnquiry() {
    if (!this.enquiry.value.company?.trim()) {
      this.api.solidErrorMessage('Company is required');
      return;
    }
    this.isUploading = true;
    const isUpdate = !!this.enquiry.value.id;
    const url = isUpdate ? 'enquiry/update' : 'enquiry/create';
     const payload = { ...this.enquiry.getRawValue(), containers: this.containers };

    this.api.post(url, payload).subscribe({
      next: (res: any) => {
        this.isUploading = false;
        this.api.successMessage(isUpdate ? 'Updated Successfully..!' : 'Created Successfully..!');
        if (!isUpdate && res?.data?.id) {
          this.currentEnquiryId = res.data.id;
          this.enquiry.patchValue({ id: res.data.id, path: res.data.path });
        }
        $('#enquiryModal').modal('hide');
        this.loadEnquiries(false);
      },
      error: (err: any) => {
        this.isUploading = false;
        this.api.exceptionHandling(err);
        this.api.solidErrorMessage(err?.error?.message || err?.message || 'Something went wrong');
      }
    });
  }

  onBusinessCardChange(event: any) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!this.currentEnquiryId) {
      this.api.solidErrorMessage('Save the enquiry first, then upload the business card.');
      return;
    }
    const fd = new FormData();
    fd.append('enquiryId', this.currentEnquiryId);
    fd.append('businessCard', file, file.name);
    this.api.post('enquiry/uploadBusinessCard', fd).subscribe({
      next: (res: any) => {
        this.api.successMessage('Business card uploaded..!');
        if (res?.data) this.enquiry.patchValue({ businessCard: res.data.businessCard, path: res.data.path });
      },
      error: (err: any) => this.api.exceptionHandling(err)
    });
  }

  // ===================== PROGRESS UPDATES =====================

  loadProgressUpdates(enquiryId: any) {
    this.api.post('enquiry/getUpdates', { enquiryId }).subscribe({
      next: (res: any) => { this.progressUpdates = res?.data || []; },
      error: (err: any) => this.api.exceptionHandling(err)
    });
  }

  openFollowUp(existing?: any) {
    this.followUp.reset();
    if (existing) this.followUp.patchValue({ ...existing });
    this.followUp.patchValue({ enquiryId: this.currentEnquiryId });
    $('#callActivityModal').modal('show');
  }

  closeFollowUp() {
    $('#callActivityModal').modal('hide');
    this.followUp.reset();
  }

  saveFollowUp() {
    const v = this.followUp.getRawValue();
    if (!v.followType || !v.contactPerson || !v.visitDate || !v.callActivity) {
      this.api.solidErrorMessage('Please fill all required fields (*)');
      return;
    }
    if (!v.enquiryId) { this.api.solidErrorMessage('Save the enquiry first.'); return; }
    const isUpdate = !!v.id;
    const url = isUpdate ? 'enquiry/updateFollowUp' : 'enquiry/addFollowUp';
    this.api.post(url, v).subscribe({
      next: () => {
        this.api.successMessage(isUpdate ? 'Updated Successfully..!' : 'Saved Successfully..!');
        this.closeFollowUp();
        this.loadProgressUpdates(this.currentEnquiryId);
      },
      error: (err: any) => this.api.exceptionHandling(err)
    });
  }

  // ===================== ATTACHMENTS =====================

  loadAttachments(enquiryId: any) {
    this.api.post('enquiry/getAttachments', { enquiryId }).subscribe({
      next: (res: any) => { this.attachments = res?.data || []; },
      error: (err: any) => this.api.exceptionHandling(err)
    });
  }

  // ── Attachments: several files at a time (any type — PDF, images incl. AVIF / WEBP, Office files …) ──
  pendingAttachments: File[] = [];
  isUploadingFiles = false;
  uploadedCount = 0;

  onAttachmentChange(event: any) {
    this.pendingAttachments = Array.from(event.target.files || []);
    this.pendingAttachment = this.pendingAttachments[0] || null;
  }

  /** uploads the chosen files one after another; a failed file is reported and the rest carry on */
  uploadAttachment(input?: HTMLInputElement) {
    if (!this.pendingAttachments.length || this.isUploadingFiles) return;
    if (!this.currentEnquiryId) { this.api.solidErrorMessage('Save the enquiry first, then upload attachments.'); return; }
    const files = [...this.pendingAttachments];
    const failed: string[] = [];
    this.isUploadingFiles = true;
    this.uploadedCount = 0;
    const next = (i: number) => {
      if (i >= files.length) {
        this.isUploadingFiles = false;
        this.pendingAttachments = [];
        this.pendingAttachment = null;
        if (input) input.value = '';
        this.loadAttachments(this.currentEnquiryId);
        const ok = files.length - failed.length;
        if (ok) this.api.successMessage(`${ok} file${ok > 1 ? 's' : ''} uploaded`);
        if (failed.length) this.api.solidErrorMessage(`Not uploaded: ${failed.join('; ')}`);
        return;
      }
      const f = files[i];
      const fd = new FormData();
      fd.append('enquiryId', this.currentEnquiryId);
      fd.append('file', f, f.name);
      this.api.post('enquiry/uploadAttachment', fd).subscribe({
        next: (r: any) => {
          if (r?.status !== 1) failed.push(`${f.name} (${r?.message || 'error'})`);
          this.uploadedCount = i + 1; next(i + 1);
        },
        error: (e: any) => {
          failed.push(`${f.name} (${e?.error?.message || e?.error?.error || e?.statusText || 'error'})`);
          this.uploadedCount = i + 1; next(i + 1);
        },
      });
    };
    next(0);
  }

  deleteAttachment(id: any) {
    this.api.post('enquiry/deleteAttachment', { id }).subscribe({
      next: () => this.loadAttachments(this.currentEnquiryId),
      error: (err: any) => this.api.exceptionHandling(err)
    });
  }

  // ===================== PAGINATION =====================

  getTotalPages(): number { return Math.ceil((+this.config.totalItems || 0) / (+this.config.limit || 10)); }
  getPages(): number[] { return Array.from({ length: this.getTotalPages() }, (_, i) => i + 1); }
  pageChanged(page: number) {
    if (page < 1 || page > this.getTotalPages()) return;
    this.config.currentPage = page;
    this.loadEnquiries(true);
  }

  // ===================== DELETE =====================

  deleteEnquiry(id: any) { this.deleteId = id; $('#modaldemo1').modal('show'); }
  cancelDelete() { $('#modaldemo1').modal('hide'); this.deleteId = null; }

  confirmDelete() {
    if (!this.deleteId) return;
    this.api.post('enquiry/update', { id: this.deleteId, status: 2 }).subscribe({
      next: () => {
        $('#modaldemo1').modal('hide');
        this.api.successMessage('Moved to Recycle Bin!');
        this.deleteId = null;
        this.loadEnquiries(false);
      },
      error: (err: any) => this.api.exceptionHandling(err)
    });
  }

  // ===================== SELECTION / BULK DELETE =====================

  toggleOne(id: number, ev: any) {
    ev?.target?.checked ? this.selectedIds.add(Number(id)) : this.selectedIds.delete(Number(id));
  }

  toggleAll(ev: any) {
    if (!ev?.target?.checked) { this.selectedIds.clear(); return; }
    this.enquiries.forEach((x: any) => this.selectedIds.add(Number(x.id)));
  }

  isAllSelected(): boolean {
    if (!this.enquiries?.length) return false;
    return this.enquiries.every((x: any) => this.selectedIds.has(Number(x.id)));
  }

  openDeleteSelected() {
    if (!this.selectedIds.size) return;
    this.deleteIds = Array.from(this.selectedIds);
    $('#bulkDeleteModal').modal('show');
  }

  cancelBulkDelete() { $('#bulkDeleteModal').modal('hide'); this.deleteIds = []; }

  confirmBulkDelete() {
    if (!this.deleteIds.length) return;
    this.api.post('enquiry/bulkUpdate', { ids: this.deleteIds, status: 2 }).subscribe({
      next: () => {
        $('#bulkDeleteModal').modal('hide');
        this.api.successMessage('Moved to Recycle Bin!');
        this.selectedIds.clear();
        this.deleteIds = [];
        this.loadEnquiries(false);
      },
      error: (err: any) => this.api.exceptionHandling(err)
    });
  }


  

openConvert(lead: any) {
  this.convertEnquiry = lead;
  $('#convertModal').modal('show');
}

cancelConvert() {
  $('#convertModal').modal('hide');
  this.convertEnquiry = null;
}

confirmConvert() {
  if (!this.convertEnquiry) return;
  this.api.post('quotation/convertFromEnquiry', { enquiryId: this.convertEnquiry.id }).subscribe({
    next: () => {
      $('#convertModal').modal('hide');
      this.api.successMessage('Converted to Quotation!');
      this.convertEnquiry = null;
      this.loadEnquiries(false);
      this.router.navigate(['/quotation']);
    },
    error: (err: any) => this.api.exceptionHandling(err)
  });
}


searchLead(field: 'company' | 'email' | 'mobile', event: any) {
  const value = (event.target.value || '').trim();
  if (value.length <= 3) return;

  const payload: any = {};
  payload[field] = value;

  this.api.post('get-lead', payload).subscribe({
    next: (res: any) => {
      const data = res?.data;
      if (!data) return;
      this.enquiry.patchValue(data);   // enquiry-shaped, id/enquiryNo already stripped
      this.api.successMessage('Auto-filled from previous record');
    },
    error: (err: any) => this.api.exceptionHandling(err)
  });
}


exportExcel() {
  const source = this.selectedIds.size
    ? this.enquiries.filter(x => this.selectedIds.has(Number(x.id)))
    : this.enquiries;

  if (!source.length) { this.api.solidErrorMessage('No enquiries to export'); return; }

  const d = (v: any) => v ? new Date(v).toLocaleDateString('en-GB') : '';

  const rows = source.map((x, i) => ({
    'S.No':                i + 1,
    // Company details
    'Customer Type':       x.customerType || '',
    'Company':             x.company || '',
    'Branch':              x.branch || '',
    'Contact Name':        x.contactName || '',
    'Designation':         x.designation || '',
    'Mobile':              x.phone || '',
    'Landline':            x.landline || '',
    'Email':               x.email || '',
    'Address':             x.address || '',
    // Enquiry details
    'Enquiry No':          x.enquiryNo || '',
    'Enquiry Date':        d(x.enquiryDate),
    'Response Cut-Off':    d(x.responseCutoffDate),
    'Applicable To': Array.isArray(x.applicableTo) ? x.applicableTo.join(', ') : (x.applicableTo || ''),
    'Enquiry Prospect':    x.enquiryProspect || '',
    'Sales Contact':       x.salesContact || '',
    'Quotation Sent':      x.quotationSent || '',
    'Template':            x.template || '',
    // Shipment details
    'Shipment Type':       x.shipmentType || '',
    'Place Of Receipt':    x.placeOfReceipt || '',
    'Origin Port':         x.originPort || '',
    'Destination Port':    x.destinationPort || '',
    'Place Of Delivery':   x.placeOfDelivery || '',
    'Cargo Type':          x.cargoType || '',
    'DG Cargo':            x.dgCargo ? 'Yes' : 'No',
    'No Of Packages':      x.noOfPackages || '',
    'Package Type':        x.packageType || '',
    'Shipment Term':       x.shipmentTerm || '',
    'WT Unit':             x.wtUnit || '',
    'Net WT':              x.netWt || '',
    'Gross WT':            x.grossWt || '',
    'Charge WT':           x.chargeWt || '',
    'Invoice Value':       x.invoiceValue || '',
    'Invoice Currency':    x.invoiceCurrency || '',
    'Pickup Location':     x.pickupLocation || '',
    'Delivery Location':   x.deliveryLocation || '',
    'Description':         x.description || '',
    'Remarks':             x.remarks || '',
    // Audit
    'Created Date':        d(x.createdAt),
    'Status':              x.status == 1 ? 'Open' : x.status == 0 ? 'Closed' : x.status == 3 ? 'Quote Converted' : '',
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Enquiries');
  XLSX.writeFile(wb, `Enquiries_${new Date().toISOString().slice(0, 10)}.xlsx`);
}


exportProgress() {
  if (!this.progressUpdates.length) { this.api.solidErrorMessage('No progress updates to export'); return; }

  const d = (v: any) => v ? new Date(v).toLocaleDateString('en-GB') : '';

  const rows = this.progressUpdates.map((u, i) => ({
    'S.No':          i + 1,
    'Follow Type':   u.followType || '',
    'Call Date':     d(u.visitDate),
    'Created By':    u.createdBy || '',
    'Followup Date': d(u.nextFollowupDate),
    'In Time':       u.inTime || '',
    'Out Time':      u.outTime || '',
    'Call Activity': u.callActivity || '',
    'Next Action':   u.nextAction || '',
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Progress');

  // name the file with the enquiry number so it's identifiable
  const label = this.enquiry.value.enquiryNo || 'enquiry';
  XLSX.writeFile(wb, `Progress_${label}_${new Date().toISOString().slice(0, 10)}.xlsx`);
}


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

private initSelect2(ref: ElementRef, control: string, value: any) {
  if (!ref?.nativeElement) return;
  const el = $(ref.nativeElement);
  if (el.hasClass('select2-hidden-accessible')) el.select2('destroy');
  el.select2({ width: '100%', placeholder: '---SELECT---', dropdownParent: this.select2Parent(el), closeOnSelect: false });
  let v = value;
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch { v = v ? [v] : []; } }
  v = Array.isArray(v) ? v : [];
  el.val(v).trigger('change');
  this.enquiry.patchValue({ [control]: v });
  el.off('change.sync').on('change.sync', () => this.enquiry.patchValue({ [control]: el.val() || [] }));
}

private async setupMultiSelects(preset?: any) {
  await this.ensureSelect2();
  if (typeof $.fn?.select2 !== 'function') return;
  setTimeout(() => { 
    this.initSelect2(this.applicableSelectRef, 'applicableTo', preset?.applicableTo || [] );
    this.initSelect2Single(this.packageSelectRef, 'packageDetails', preset?.packageDetails || '');
   }, 0);
}

private destroyMultiSelects() {
  const el = this.applicableSelectRef?.nativeElement && $(this.applicableSelectRef.nativeElement);
  if (el && el.hasClass('select2-hidden-accessible')) el.select2('destroy');
}



/** the list opens inside the field's own box, so it sits right under the field however far the popup is scrolled */
private select2Parent(el: any) {
  const box = el.parent();
  box.css('position', 'relative');
  return box;
}

private initSelect2Single(ref: ElementRef, control: string, value: any) {
  if (!ref?.nativeElement) return;
  const el = $(ref.nativeElement);
  if (el.hasClass('select2-hidden-accessible')) el.select2('destroy');
  el.select2({ width: '100%', placeholder: '---SELECT---', dropdownParent: this.select2Parent(el), allowClear: true });
  el.val(value || '').trigger('change');
  el.prop('disabled', !this.isFcl());
  this.enquiry.patchValue({ [control]: value || '' });
  el.off('change.sync').on('change.sync', () => this.enquiry.patchValue({ [control]: el.val() || '' }));
}


}