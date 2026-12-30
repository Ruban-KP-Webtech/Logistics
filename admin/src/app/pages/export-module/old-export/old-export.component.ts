import { CommonModule } from '@angular/common';
import { Component, OnInit, OnDestroy } from '@angular/core';
import { FormGroup, FormControl, ReactiveFormsModule, FormsModule } from '@angular/forms';
import { ApiService } from '../../../services/api/api.service';
import { StorageService } from '../../../services/storage/storage.service';
declare var $: any;


@Component({
  selector: 'app-old-export',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule],
  templateUrl: './old-export.component.html',
  styleUrl: './old-export.component.scss'
})
export class OldExportComponent {

  private searchTimer: any = null;
  private delay = 400;

  booking: FormGroup = new FormGroup({});
  bookings: any[] = [];
  config: any = {};

  // rate lines + containers (repeating rows)
  sellingCharges: any[] = [];
  purchaseCharges: any[] = [];

  purchaseBills: any[] = [];
  vouchers: any[] = [];


  containers: any[] = [];
  rateTab: 'SELLING' | 'PURCHASE' = 'SELLING';
  purchaseTab: 'BILL' | 'VOUCHER' = 'BILL';


  deleteId: any = null;
  selectedIds: Set<number> = new Set<number>();
  deleteIds: number[] = [];

  isLoading = true;
  isSaving = false;

  // masters / options
  shipmentTypes: string[] = [];
  cargoTypes: string[] = [];
  packageTypes: string[] = [];
  salesContacts: string[] = [];
  companyTypes = ['SHIPPER', 'CONSIGNEE', 'AGENT', 'LINER'];
  wtUnits = ['KGS', 'LBS', 'TON'];
  currencies = ['INR', 'USD', 'EUR', 'GBP', 'AED'];
  contractTypes = ['FOB', 'CIF', 'CFR', 'EXW', 'DAP', 'DDP'];
  preCarriageOptions = ['ROAD', 'RAIL', 'SEA', 'AIR'];
  billStatuses = ['DRAFT_BILL', 'FINAL_BILL', 'CANCELLED'];
  payableByOptions = ['S', 'C', 'A'];   // Shipper / Consignee / Agent


  invoices: any[] = [];
  lengthUnits = ['CM', 'INCH', 'MTR', 'FT'];
  areaUnits   = ['SQMT', 'SQFT', 'SQCM'];


shippingBills: any[] = [];
transports: any[] = [];
transShipments: any[] = [];


internalDocs: any[] = [];
customerDocs: any[] = [];
attachmentTypes = ['INVOICE', 'INVOICE TYPE', 'BL COPY', 'LEO COPY', 'PACKING LIST', 'SHIPPING BILL', 'OTHER'];

currentUserName = '';

  // quotations to pull rates from
  quotations: any[] = [];

  constructor(private api: ApiService, private storage : StorageService) {}

  ngOnInit(): void {
    this.config = {
      limit: 10, currentPage: 1, totalItems: 0,
      bookingNo: '', bookingRef: '', invoiceNo: '', linerBkNo: '', cntrNo: '',
      shipmentType: '', indentNo: '', shipperRef: '', consigneeRef: '',
      sbNo: '', beNo: '', hblHawbNo: '', mblMawbNo: '',
      placeOfReceipt: '', placeOfDelivery: '', companyType: '', template: '',
      status: 'null', dateFrom: '', dateTo: '',
      ataFrom: '', ataTo: '', atdFrom: '', atdTo: ''
    };

    this.currentUserName = this.storage.getUserDetails()?.firstname || 'ADMIN';

    this.initForm();
    this.loadMasters();
    this.loadBookings(true);
  }

  ngOnDestroy(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
  }

  loadMasters() {
    this.api.post('master/getMasters', {}).subscribe({
      next: (res: any) => {
        const d = res?.data || {};
        this.shipmentTypes = d.shipmentTypes || [];
        this.cargoTypes    = d.cargoTypes    || [];
        this.packageTypes  = d.packageTypes  || [];
        this.salesContacts = d.salesContacts || [];
      },
      error: () => {}
    });
    // quotations for "Get Rates From Quotation"
    this.api.post('quotation/getQuotations', { limit: 500, offset: 0 }).subscribe({
      next: (res: any) => { this.quotations = res?.data || []; },
      error: () => {}
    });
  }

  initForm() {
    const fc = () => new FormControl('');
    this.booking = new FormGroup({
      id: fc(), quotationId: fc(), bookingNo: fc(), bookingRef: fc(),
      bookingDate: fc(), indentNo: fc(), invoiceNo: fc(), sbNo: fc(), beNo: fc(),
      hblHawbNo: fc(), mblMawbNo: fc(), linerBkNo: fc(), linerBkgDate: fc(),
      companyType: fc(), shipmentType: fc(), template: fc(),
      // parties
      shipper: fc(), shipperBranch: fc(), shipperRef: fc(),
      consignee: fc(), consigneeBranch: fc(), consigneeRef: fc(),
      forwarder: fc(), forwarderRef: fc(), liner: fc(), linerBranch: fc(),
      notifyParty: fc(), customHouseAgent: fc(), customHouseAgentRef: fc(),
      transporter: fc(), transporterRef: fc(), overseasAgent: fc(), overseasAgentRef: fc(),
      containerFreightStation: fc(), bookingParty: fc(), salesContact: fc(), customerCare: fc(),
      // vessel
      vesselName: fc(), voyageNo: fc(), vesselCutOffDate: fc(),
      // route
      placeOfReceipt: fc(), placeOfDelivery: fc(), originPort: fc(), destinationPort: fc(), preCarriageBy: fc(),
      // shipment
      noOfPackages: fc(), packageType: fc(), cargoType: fc(), grossWt: fc(), netWt: fc(),
      wtUnit: new FormControl('KGS'), volumeCbm: fc(), natureOfContract: fc(),
      cargoReceivedDate: fc(), noOfContainer: fc(), commodity: fc(), remarks: fc(),
      ataDate: fc(), atdDate: fc(),

      hblNo: fc(), hblDate: fc(), mblNo: fc(), mblDate: fc(),
      oblNo: fc(), oblDate: fc(), siReceivedDt: fc(),
      stuffedBy: fc(), stuffingType: fc(), plotValidityDt: fc(),
      transitDays: fc(), deliveryDate: fc(), amsSubmission: fc(),


      lengthHeightUnit: new FormControl('CM'),
      areaUnit: new FormControl('SQMT'),
      status: new FormControl(1),
    });
  }

  // ===================== LIST =====================

  loadBookings(showLoader: boolean) {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      if (showLoader) this.isLoading = true;
      const limit = +this.config.limit || 10;
      const offset = (+this.config.currentPage - 1) * limit;

      const payload: any = { limit, offset };
      Object.keys(this.config).forEach((k) => {
        if (['limit', 'currentPage', 'totalItems', 'status'].includes(k)) return;
        const v = this.config[k];
        if (v !== '' && v !== null && v !== undefined) payload[k] = typeof v === 'string' ? v.trim() : v;
      });
      if (this.config.status !== 'null' && this.config.status !== null && this.config.status !== undefined) {
        payload.status = Number(this.config.status);
      }

      this.api.post('expBooking/getBookings', payload).subscribe({
        next: (res: any) => {
          this.bookings = (res?.data || []).filter((x: any) => x.status == 0 || x.status == 1);
          this.config.totalItems = res?.count ?? 0;
          this.isLoading = false;
        },
        error: (err: any) => { this.isLoading = false; this.api.exceptionHandling(err); }
      });
    }, this.delay);
  }

  clearFilters() {
    Object.keys(this.config).forEach((k) => {
      if (['limit', 'currentPage', 'totalItems'].includes(k)) return;
      this.config[k] = k === 'status' ? 'null' : '';
    });
    this.config.currentPage = 1;
    this.loadBookings(true);
  }

  // ===================== CREATE / EDIT =====================

  openBooking() {
    this.booking.reset();
    this.booking.patchValue({ status: 1, wtUnit: 'KGS', bookingDate: new Date().toISOString().slice(0, 10) });
    this.sellingCharges = []; this.purchaseCharges = []; this.containers = []; this.invoices = []; this.shippingBills = [];
    this.transports = []; this.internalDocs = []; this.customerDocs = []; this.transShipments = [];
    this.rateTab = 'SELLING';
    $('#bookingModal').modal('show');
  }

  editBooking(data: any) {
    this.booking.patchValue({ ...data });

    this.invoices = Array.isArray(data.invoices) ? [...data.invoices] : [];
    this.shippingBills = Array.isArray(data.shippingBills) ? [...data.shippingBills] : [];
    this.transports = Array.isArray(data.transports) ? [...data.transports] : [];
    this.internalDocs = Array.isArray(data.internalDocs) ? [...data.internalDocs] : [];
    this.customerDocs = Array.isArray(data.customerDocs) ? [...data.customerDocs] : [];
    this.transShipments = Array.isArray(data.transShipments) ? [...data.transShipments] : [];

    this.sellingCharges  = Array.isArray(data.sellingCharges)  ? [...data.sellingCharges]  : [];
    this.purchaseCharges = Array.isArray(data.purchaseCharges) ? [...data.purchaseCharges] : [];
    this.containers      = Array.isArray(data.containers)      ? [...data.containers]      : [];
    this.rateTab = 'SELLING';
    $('#bookingModal').modal('show');
  }

  closeBooking() {
    $('#bookingModal').modal('hide');
    this.booking.reset();
    this.sellingCharges = []; this.purchaseCharges = []; this.containers = [];
  }

  upsertBooking() {
    if (!this.booking.value.shipper?.trim())   { this.api.solidErrorMessage('Shipper is required'); return; }
    if (!this.booking.value.consignee?.trim()) { this.api.solidErrorMessage('Consignee is required'); return; }
    this.isSaving = true;
    const isUpdate = !!this.booking.value.id;
    const url = isUpdate ? 'expBooking/update' : 'expBooking/create';

    const payload = {
      ...this.booking.getRawValue(),
      sellingCharges:  this.sellingCharges,
      purchaseCharges: this.purchaseCharges,
      invoices: this.invoices,
      shippingBills: this.shippingBills,
      transports: this.transports,
      internalDocs: this.internalDocs,
      customerDocs: this.customerDocs,
      containers:      this.containers,
      transShipments: this.transShipments,
    };

    this.api.post(url, payload).subscribe({
      next: (res: any) => {
        this.isSaving = false;
        this.api.successMessage(isUpdate ? 'Updated Successfully..!' : 'Created Successfully..!');
        if (!isUpdate && res?.data?.id) this.booking.patchValue({ id: res.data.id, bookingNo: res.data.bookingNo });
        $('#bookingModal').modal('hide');
        this.loadBookings(false);
      },
      error: (err: any) => {
        this.isSaving = false;
        this.api.exceptionHandling(err);
        this.api.solidErrorMessage(err?.error?.message || 'Something went wrong');
      }
    });
  }

  // ── Rate lines ──
  newChargeRow() {
    return {
      chargeType: '', currency: 'INR', exchangeRate: '1', ratePerUnit: '', unit: '',
      noOfUnits: '1', netAmt: '', taxPct: '0', taxTotal: '', total: '', payableBy: 'S', billStatus: 'DRAFT_BILL'
    };
  }
  addCharge(list: 'SELLING' | 'PURCHASE') {
    (list === 'SELLING' ? this.sellingCharges : this.purchaseCharges).push(this.newChargeRow());
  }
  removeCharge(list: 'SELLING' | 'PURCHASE', i: number) {
    (list === 'SELLING' ? this.sellingCharges : this.purchaseCharges).splice(i, 1);
  }

  addBill()    { this.purchaseBills.push({ billType:'', billNo:'', payableAmount:'', discount:'', paidAmount:'', outstanding:'', createdBy:'', createdDate:'', billStatus:'DRAFT_BILL' }); }
removeBill(i: number) { this.purchaseBills.splice(i, 1); }

addVoucher() { this.vouchers.push({ voucherNo:'', voucherDate:'', payableTo:'', payableMode:'', amount:'', vStatus:'', createdBy:'', createdDate:'', verifiedBy:'', verifiedDate:'' }); }
removeVoucher(i: number) { this.vouchers.splice(i, 1); }


addTransport() {
  this.transports.push({ driver: '', vehicleNo: '', startDateTime: '', endDateTime: '' });
}
removeTransport(i: number) { this.transports.splice(i, 1); }

generateEway() {
  this.api.solidErrorMessage('Save the booking, then generate the E-Way bill.');
  // wire to your e-way endpoint when ready
}


addInvoice() {
  // gross total defaults to the selling charge total
  this.invoices.push({
    invNo: '',
    invDate: new Date().toISOString().slice(0, 10),
    invTo: this.booking.value.consignee || '',
    invCurrency: 'INR',
    grossTotal: this.chargeTotal(this.sellingCharges).toFixed(2),
    invStatus: 'DRAFT_BILL',
  });
}
removeInvoice(i: number) { this.invoices.splice(i, 1); }

previewInvoice(inv: any) {
  // open your invoice PDF endpoint / route
  this.api.solidErrorMessage('Save the booking, then generate the invoice PDF.');
  // e.g. window.open(`${this.api.baseUrl}expBooking/invoicePdf?id=${this.booking.value.id}&inv=${inv.invNo}`, '_blank');
}
packingList(inv: any) {
  this.api.solidErrorMessage('Packing list PDF — hook to your report endpoint.');
}


addShippingBill() {
  this.shippingBills.push({
    sbNo: '', sbDate: '', egmNo: '', fobValue: '',
    movementDate: '', fobCurrency: 'INR',
  });
}
removeShippingBill(i: number) { this.shippingBills.splice(i, 1); }


generateVgm()   { this.api.solidErrorMessage('VGM — hook to your VGM report endpoint.'); }
excelUploadContainers() { this.api.solidErrorMessage('Excel upload for containers — wire to your import endpoint.'); }


addDoc(cat: 'INTERNAL' | 'CUSTOMER') {
  const row = {
    fileName: '', attachmentType: '',
    createdBy: this.currentUserName || 'ADMIN',
    createdDate: new Date().toISOString().slice(0, 10),
    fileData: null as File | null,
  };
  (cat === 'INTERNAL' ? this.internalDocs : this.customerDocs).push(row);
}
removeDoc(cat: 'INTERNAL' | 'CUSTOMER', i: number) {
  (cat === 'INTERNAL' ? this.internalDocs : this.customerDocs).splice(i, 1);
}
onDocFile(e: any, d: any) {
  const f = e.target.files?.[0];
  if (f) { d.fileName = f.name; d.fileData = f; }   // fileData kept for when backend upload is wired
}
sendDocMail(d: any) {
  this.api.solidErrorMessage('Send Mail — will be wired to the email endpoint later.');
}


addTransShipment() {
  this.transShipments.push({
    from: '', vessel: '', voyage: '', berthingDate: '',
    etd: '', atd: '', to: '', eta: '', ata: ''
  });
}
removeTransShipment(i: number) { this.transShipments.splice(i, 1); }

liveTracking() {
  this.api.solidErrorMessage('Live tracking — will be wired to the tracking service later.');
}


  // auto-calc net / tax / total for a charge row
  recalc(c: any) {
    const rate = parseFloat(c.ratePerUnit) || 0;
    const units = parseFloat(c.noOfUnits) || 0;
    const ex = parseFloat(c.exchangeRate) || 1;
    const net = rate * units * ex;
    const taxPct = parseFloat(c.taxPct) || 0;
    const taxTotal = (net * taxPct) / 100;
    c.netAmt = net.toFixed(2);
    c.taxTotal = taxTotal.toFixed(2);
    c.total = (net + taxTotal).toFixed(2);
  }
  chargeTotal(list: any[]): number {
    return list.reduce((s, c) => s + (parseFloat(c.total) || 0), 0);
  }

  // ── Containers ──
addContainer() {
  this.containers.push({
    containerNo: '', containerType: '', linerSealNo: '', customsSealNo: '',
    otSealNo: '', plot: '', docNoOfPkgs: '', docGrossWt: '', docNetWt: '', docVolume: ''
  });
}

  removeContainer(i: number) { this.containers.splice(i, 1); }

  // ── Get rates from quotation ──
  quotationToFetch = '';
  fetchRatesFromQuotation() {
    if (!this.quotationToFetch) { this.api.solidErrorMessage('Select a quotation'); return; }
    this.api.post('expBooking/getRatesFromQuotation', { quotationId: this.quotationToFetch }).subscribe({
      next: (res: any) => {
        const d = res?.data || {};
        if (Array.isArray(d.sellingCharges)) this.sellingCharges = d.sellingCharges;
        if (d.header) this.booking.patchValue({ ...d.header });
        this.api.successMessage('Rates pulled from quotation');
      },
      error: (err: any) => this.api.exceptionHandling(err)
    });
  }

  // ===================== PAGINATION =====================

  getTotalPages(): number { return Math.ceil((+this.config.totalItems || 0) / (+this.config.limit || 10)); }
  getPages(): number[] { return Array.from({ length: this.getTotalPages() }, (_, i) => i + 1); }
  pageChanged(page: number) {
    if (page < 1 || page > this.getTotalPages()) return;
    this.config.currentPage = page; this.loadBookings(true);
  }

  // ===================== DELETE =====================

  deleteBooking(id: any) { this.deleteId = id; $('#modaldemo1').modal('show'); }
  cancelDelete() { $('#modaldemo1').modal('hide'); this.deleteId = null; }
  confirmDelete() {
    if (!this.deleteId) return;
    this.api.post('expBooking/update', { id: this.deleteId, status: 2 }).subscribe({
      next: () => {
        $('#modaldemo1').modal('hide');
        this.api.successMessage('Moved to Recycle Bin!');
        this.deleteId = null; this.loadBookings(false);
      },
      error: (err: any) => this.api.exceptionHandling(err)
    });
  }

  // ===================== SELECTION / BULK DELETE =====================

  toggleOne(id: number, ev: any) { ev?.target?.checked ? this.selectedIds.add(Number(id)) : this.selectedIds.delete(Number(id)); }
  toggleAll(ev: any) { if (!ev?.target?.checked) { this.selectedIds.clear(); return; } this.bookings.forEach((x: any) => this.selectedIds.add(Number(x.id))); }
  isAllSelected(): boolean { if (!this.bookings?.length) return false; return this.bookings.every((x: any) => this.selectedIds.has(Number(x.id))); }
  openDeleteSelected() { if (!this.selectedIds.size) return; this.deleteIds = Array.from(this.selectedIds); $('#bulkDeleteModal').modal('show'); }
  cancelBulkDelete() { $('#bulkDeleteModal').modal('hide'); this.deleteIds = []; }
  confirmBulkDelete() {
    if (!this.deleteIds.length) return;
    this.api.post('expBooking/bulkUpdate', { ids: this.deleteIds, status: 2 }).subscribe({
      next: () => {
        $('#bulkDeleteModal').modal('hide');
        this.api.successMessage('Moved to Recycle Bin!');
        this.selectedIds.clear(); this.deleteIds = []; this.loadBookings(false);
      },
      error: (err: any) => this.api.exceptionHandling(err)
    });
  }

}



