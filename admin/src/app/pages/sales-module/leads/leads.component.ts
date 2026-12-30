import { CommonModule } from '@angular/common';
import { Component, OnInit, OnDestroy, ViewChild, ElementRef, ViewChildren, QueryList, AfterViewInit  } from '@angular/core';
import { FormGroup, FormControl, ReactiveFormsModule, FormsModule } from '@angular/forms';

import { ApiService } from '../../../services/api/api.service';
import { Router } from '@angular/router';
import { CompanyPickerComponent } from '../../../components/company-picker/company-picker.component';
import { CompanyFormComponent } from '../../../components/company-form/company-form.component';

declare var $: any;
import * as XLSX from 'xlsx';
declare var intlTelInput: any;


@Component({
  selector: 'app-leads',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule, CompanyPickerComponent, CompanyFormComponent],
  templateUrl: './leads.component.html',
  styleUrl: './leads.component.scss'
})
export class LeadsComponent implements OnInit, OnDestroy {

@ViewChildren('phoneInput') phoneInputs!: QueryList<ElementRef>;
private itiRows: any[] = [];


@ViewChild('serviceSelect') serviceSelectRef!: ElementRef;
@ViewChild('applicableSelect') applicableSelectRef!: ElementRef;


@ViewChild(CompanyFormComponent) companyForm!: CompanyFormComponent;


  private searchTimer: any = null;
  private delay = 400;

  private loadingLead = false;     // true while a saved lead is being loaded into the form
private lastAutoCode = '';


  lead: FormGroup = new FormGroup({});
  followUp: FormGroup = new FormGroup({});

  leads: any[] = [];
  config: any = {};

  deleteId: any = null;
  selectedIds: Set<number> = new Set<number>();
  deleteIds: number[] = [];

  isLoading = true;
  isUploading = false;



  currentLeadId: any = null;
  contacts: any[] = [];
  progressUpdates: any[] = [];
  attachments: any[] = [];
  pendingAttachment: File | null = null;

  convertLead: any = null;

  // Dropdown options — adjust to your master data / API
countries: string[] = [
  'Afghanistan',
  'Åland Islands',
  'Albania',
  'Algeria',
  'American Samoa',
  'Andorra',
  'Angola',
  'Anguilla',
  'Antarctica',
  'Antigua and Barbuda',
  'Argentina',
  'Armenia',
  'Aruba',
  'Australia',
  'Austria',
  'Azerbaijan',
  'Bahamas',
  'Bahrain',
  'Bangladesh',
  'Barbados',
  'Belarus',
  'Belgium',
  'Belize',
  'Benin',
  'Bermuda',
  'Bhutan',
  'Bolivia',
  'Bonaire, Sint Eustatius and Saba',
  'Bosnia and Herzegovina',
  'Botswana',
  'Bouvet Island',
  'Brazil',
  'British Indian Ocean Territory',
  'Brunei Darussalam',
  'Bulgaria',
  'Burkina Faso',
  'Burundi',
  'Cambodia',
  'Cameroon',
  'Canada',
  'Cape Verde',
  'Cayman Islands',
  'Central African Republic',
  'Chad',
  'Chile',
  'China',
  'Christmas Island',
  'Cocos (Keeling) Islands',
  'Colombia',
  'Comoros',
  'Congo',
  'Congo, Democratic Republic of the',
  "Côte d'Ivoire",
  'Costa Rica',
  'Croatia',
  'Cuba',
  'Curaçao',
  'Cyprus',
  'Czech Republic',
  'Denmark',
  'Djibouti',
  'Dominica',
  'Dominican Republic',
  'Ecuador',
  'Egypt',
  'El Salvador',
  'Equatorial Guinea',
  'Eritrea',
  'Estonia',
  'Ethiopia',
  'Falkland Islands',
  'Faroe Islands',
  'Fiji',
  'Finland',
  'France',
  'French Guiana',
  'French Polynesia',
  'French Southern Territories',
  'Gabon',
  'Gambia',
  'Georgia',
  'Germany',
  'Ghana',
  'Gibraltar',
  'Greece',
  'Greenland',
  'Grenada',
  'Guadeloupe',
  'Guam',
  'Guatemala',
  'Guernsey',
  'Guinea',
  'Guinea-Bissau',
  'Guyana',
  'Haiti',
  'Heard Island and McDonald Islands',
  'Holy See (Vatican City State)',
  'Honduras',
  'Hong Kong',
  'Hungary',
  'Iceland',
  'India',
  'Indonesia',
  'Iran',
  'Iraq',
  'Ireland',
  'Isle of Man',
  'Israel',
  'Italy',
  'Jamaica',
  'Japan',
  'Jersey',
  'Jordan',
  'Kazakhstan',
  'Kenya',
  'Kiribati',
  "Korea, Democratic People's Republic of",
  'Korea, Republic of',
  'Kuwait',
  'Kyrgyzstan',
  "Lao People's Democratic Republic",
  'Latvia',
  'Lebanon',
  'Lesotho',
  'Liberia',
  'Libya',
  'Liechtenstein',
  'Lithuania',
  'Luxembourg',
  'Macao',
  'Madagascar',
  'Malawi',
  'Malaysia',
  'Maldives',
  'Mali',
  'Malta',
  'Marshall Islands',
  'Martinique',
  'Mauritania',
  'Mauritius',
  'Mayotte',
  'Mexico',
  'Micronesia',
  'Moldova',
  'Monaco',
  'Mongolia',
  'Montenegro',
  'Montserrat',
  'Morocco',
  'Mozambique',
  'Myanmar',
  'Namibia',
  'Nauru',
  'Nepal',
  'Netherlands',
  'New Caledonia',
  'New Zealand',
  'Nicaragua',
  'Niger',
  'Nigeria',
  'Niue',
  'Norfolk Island',
  'Northern Mariana Islands',
  'Norway',
  'Oman',
  'Pakistan',
  'Palau',
  'Palestine',
  'Panama',
  'Papua New Guinea',
  'Paraguay',
  'Peru',
  'Philippines',
  'Pitcairn',
  'Poland',
  'Portugal',
  'Puerto Rico',
  'Qatar',
  'Réunion',
  'Romania',
  'Russian Federation',
  'Rwanda',
  'Saint Barthélemy',
  'Saint Helena, Ascension and Tristan da Cunha',
  'Saint Kitts and Nevis',
  'Saint Lucia',
  'Saint Martin (French part)',
  'Saint Pierre and Miquelon',
  'Saint Vincent and the Grenadines',
  'Samoa',
  'San Marino',
  'Sao Tome and Principe',
  'Saudi Arabia',
  'Senegal',
  'Serbia',
  'Seychelles',
  'Sierra Leone',
  'Singapore',
  'Sint Maarten',
  'Slovakia',
  'Slovenia',
  'Solomon Islands',
  'Somalia',
  'South Africa',
  'South Georgia and the South Sandwich Islands',
  'South Sudan',
  'Spain',
  'Sri Lanka',
  'Sudan',
  'Suriname',
  'Svalbard and Jan Mayen',
  'Eswatini',
  'Sweden',
  'Switzerland',
  'Syrian Arab Republic',
  'Taiwan',
  'Tajikistan',
  'Tanzania',
  'Thailand',
  'Timor-Leste',
  'Togo',
  'Tokelau',
  'Tonga',
  'Trinidad and Tobago',
  'Tunisia',
  'Turkey',
  'Turkmenistan',
  'Turks and Caicos Islands',
  'Tuvalu',
  'Uganda',
  'Ukraine',
  'United Arab Emirates',
  'United Kingdom',
  'United States',
  'United States Minor Outlying Islands',
  'Uruguay',
  'Uzbekistan',
  'Vanuatu',
  'Venezuela',
  'Vietnam',
  'Virgin Islands, British',
  'Virgin Islands, U.S.',
  'Wallis and Futuna',
  'Western Sahara',
  'Yemen',
  'Zambia',
  'Zimbabwe'
];


applicableToOptions: string[] = ['Freight Forwarder', 'Customs Clearance Agent', 'Handling Agent', 'Liner Agent'];



  // leadSources: string[] = ['Website', 'Reference', 'Cold Call', 'Email Campaign', 'Exhibition'];
  // cargoTypes: string[] = ['General', 'Hazardous', 'Perishable', 'Liquid'];
  // serviceTypes: string[] = ['Air Freight', 'Sea Freight', 'Road Transport', 'Customs Clearance'];
  // templates: string[] = [];
  // followTypes: string[] = ['Call', 'Visit', 'Email', 'Meeting'];


  leadSources: string[] = [];
cargoTypes: string[] = [];
serviceTypes: string[] = [];
templates: string[] = [];
followTypes: string[] = [];
salesContacts: string[] = [];


// Add-master modal state
masterType = '';
masterLabel = '';
masterName = '';


  constructor(private api: ApiService, private router: Router) {}

  ngOnInit(): void {
    this.config = {
      limit: 10, currentPage: 1, totalItems: 0,
      companyName: '', salesContact: '', domesticOverseas: '',
      country: '', prospect: '', leadSource: '',
      cargoType: '', serviceType: '', template: '',
      dateFrom: '', dateTo: '', status: 'null'
    };
    this.initForm();
    this.loadMasters();
    this.loadCompanies();
    this.initFollowUpForm();
    this.loadLeads(true);
  }


  ngAfterViewInit(): void {
  // re-init whenever rows are added/removed
  this.phoneInputs.changes.subscribe(() => this.initPhoneRows());
  this.initPhoneRows();
}


private makeCode(name: string): string {
  const s = `${name || ''}`.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return s.length <= 4 ? s : s.slice(0, 2) + s.slice(-2);
}


private initPhoneRows() {
  if (typeof intlTelInput === 'undefined') return;
  // destroy old instances
  this.itiRows.forEach(i => i?.destroy?.());
  this.itiRows = [];

  this.phoneInputs.forEach((ref) => {
    const el = ref.nativeElement as HTMLInputElement;
    const idx = +(el.getAttribute('data-idx') || 0);
    const iti = intlTelInput(el, {
      initialCountry: 'in',
      separateDialCode: true,
      utilsScript: 'assets/libs/intl-tel-input/build/js/utils.js',
    });

    // // preset saved country if any
    // if (this.contacts[idx]?.countryCode) {
    //   try { iti.setNumber((this.contacts[idx].countryCode || '') + (this.contacts[idx].phone || '')); } catch {}
    // }

        // ---- preset (clean) ----
    const row = this.contacts[idx] || {};
    const dial = (row.countryCode || '+91').replace(/\D/g, '');      // "91"
    let digits = (row.phone || '').replace(/\D/g, '');                // strip +, spaces
    if (digits.startsWith(dial)) digits = digits.slice(dial.length);  // remove dup country code
    if (digits) { try { iti.setNumber('+' + dial + digits); } catch {} }
    


    const sync = () => {
      const c = iti.getSelectedCountryData();
      this.contacts[idx].countryCode = '+' + (c?.dialCode || '');
      this.contacts[idx].phone = el.value;   // national number
    };
    el.addEventListener('input', sync);
    el.addEventListener('countrychange', sync);
    this.itiRows[idx] = iti;
  });
}

  ngOnDestroy(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
  }

  loadMasters() {
  this.api.post('master/getMasters', {}).subscribe({
    next: (res: any) => {
      const d = res?.data || {};
      this.leadSources   = d.leadSources   || [];
      this.cargoTypes    = d.cargoTypes    || [];
      this.serviceTypes  = d.serviceTypes  || [];
      this.templates     = d.templates     || [];
      this.followTypes   = d.followTypes   || [];
      this.salesContacts = d.salesContacts || [];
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
  if (!name) {
    this.api.solidErrorMessage(`${this.masterLabel} name is required`);
    return;
  }
  this.api.post('master/addMaster', { type: this.masterType, name }).subscribe({
    next: () => {
      this.api.successMessage(`${this.masterLabel} added..!`);
      $('#addMasterModal').modal('hide');
      this.masterName = '';
      this.loadMasters();

        setTimeout(() => this.initSelect2(this.serviceSelectRef, 'serviceType', this.lead.value.serviceType), 300);

    },
    error: (err: any) => {
      this.api.exceptionHandling(err);
      this.api.solidErrorMessage(err?.error?.message || 'Could not add option');
    }
  });
}

dialCodes = [
  { code: '+91',  flag: '🇮🇳', name: 'India' },
  { code: '+1',   flag: '🇺🇸', name: 'USA/Canada' },
  { code: '+44',  flag: '🇬🇧', name: 'UK' },
  { code: '+971', flag: '🇦🇪', name: 'UAE' },
  { code: '+65',  flag: '🇸🇬', name: 'Singapore' },
  { code: '+86',  flag: '🇨🇳', name: 'China' },
  { code: '+49',  flag: '🇩🇪', name: 'Germany' },
  { code: '+33',  flag: '🇫🇷', name: 'France' },
  { code: '+81',  flag: '🇯🇵', name: 'Japan' },
  { code: '+61',  flag: '🇦🇺', name: 'Australia' },
  { code: '+94',  flag: '🇱🇰', name: 'Sri Lanka' },
  { code: '+880', flag: '🇧🇩', name: 'Bangladesh' },
  { code: '+92',  flag: '🇵🇰', name: 'Pakistan' },
  { code: '+966', flag: '🇸🇦', name: 'Saudi Arabia' },
  { code: '+60',  flag: '🇲🇾', name: 'Malaysia' },
  { code: '+31',  flag: '🇳🇱', name: 'Netherlands' },
  { code: '+7',   flag: '🇷🇺', name: 'Russia' },
];
 


  initForm() {
    this.lead = new FormGroup({
      id: new FormControl(''),
      companyName: new FormControl(''),
      salesContact: new FormControl(''),
      domesticOverseas: new FormControl(''),

      companyCode: new FormControl(''),

serviceType: new FormControl([]),
applicableTo: new FormControl([]),


      companyProfile: new FormControl(''),
      address: new FormControl(''),
      city: new FormControl(''),
      state: new FormControl(''),
      country: new FormControl(''),
      pinCode: new FormControl(''),
      website: new FormControl(''),
      prospect: new FormControl(''),
      leadSource: new FormControl(''),
      cargoType: new FormControl(''),
      nextFollowupDate: new FormControl(''),
      path: new FormControl(''),
      businessCard: new FormControl(''),
      status: new FormControl(1),
    });

    this.lead.get('companyName')!.valueChanges.subscribe((name: any) => {
  if (this.loadingLead) return;
  const cur = `${this.lead.value.companyCode || ''}`;
  if (cur && cur !== this.lastAutoCode) return;      // user typed their own code, leave it alone
  this.lastAutoCode = this.makeCode(name);
  this.lead.patchValue({ companyCode: this.lastAutoCode }, { emitEvent: false });
});

  }

  initFollowUpForm() {
    this.followUp = new FormGroup({
      id: new FormControl(''),
      leadId: new FormControl(''),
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

  initMasterForm() {


  }


openCompanyForm(typed?: string) {
  this.companyForm.openNew('', typed || this.lead.value.companyName || '');
}

onCompanySaved(c: any) {
  this.loadCompanies();
  this.pickedCompany = '';            // was set to the new name, which made the next line return early
  this.onCompanyPicked(c);            // fills name, address, city, state, country, pin and the contact
}


  // ===================== LEAD CRUD =====================

  loadLeads(showLoader: boolean) {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      if (showLoader) this.isLoading = true;
      const limit = +this.config.limit || 10;
      const offset = (+this.config.currentPage - 1) * limit;

      const payload: any = { limit, offset, currentPage: this.config.currentPage };

      if (this.config.companyName?.trim()) payload.companyName = this.config.companyName.trim();
      if (this.config.salesContact?.trim()) payload.salesContact = this.config.salesContact.trim();
      if (this.config.domesticOverseas) payload.domesticOverseas = this.config.domesticOverseas;
      if (this.config.country) payload.country = this.config.country;
      if (this.config.prospect) payload.prospect = this.config.prospect;
      if (this.config.leadSource) payload.leadSource = this.config.leadSource;
      if (this.config.cargoType) payload.cargoType = this.config.cargoType;
      if (this.config.serviceType) payload.serviceType = this.config.serviceType;
      if (this.config.template) payload.template = this.config.template;
      if (this.config.dateFrom) payload.dateFrom = this.config.dateFrom; // "YYYY-MM-DD"
      if (this.config.dateTo) payload.dateTo = this.config.dateTo;
      if (this.config.status !== 'null' && this.config.status !== null && this.config.status !== undefined) {
        payload.status = Number(this.config.status);
      }

      this.api.post('lead/getLeads', payload).subscribe({
        next: (res: any) => {
          this.leads = (res?.data || []).filter((x: any) => x.status == 0 || x.status == 1 || x.status == 3);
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
      companyName: '', salesContact: '', domesticOverseas: '',
      country: '', prospect: '', leadSource: '',
      cargoType: '', serviceType: '', template: '',
      dateFrom: '', dateTo: '', status: 'null',
      currentPage: 1
    };
    this.loadLeads(true);
  }

  // ---- open modal for NEW lead ----
  openLead() {
    this.lead.reset();
    this.lastAutoCode = '';
    this.lead.patchValue({ status: 1 });
    this.currentLeadId = null;
    this.pickedCompany = '';
    this.contacts = [];
    this.progressUpdates = [];
    this.attachments = [];
    this.pendingAttachment = null;
    $('#leadModal').modal('show');


      this.setupMultiSelects();          // ← add

  }

  // ---- open modal for EXISTING lead ----
  editLead(data: any) {
this.loadingLead = true;
this.lead.patchValue({ ...data });
this.loadingLead = false;
this.lastAutoCode = '';


    ['serviceType', 'applicableTo'].forEach((k) => {
  let v = (data as any)[k];
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch { v = v ? [v] : []; } }
  this.lead.patchValue({ [k]: Array.isArray(v) ? v : [] });
});


    console.log("this.lead =", this.lead.value);

    this.currentLeadId = data.id;
    this.pickedCompany = `${data.companyName || ''}`.trim().toUpperCase();   // reopening doesn't re-fill the address

    // MariaDB returns JSON columns as text — read it back into a list, or the Contact grid shows empty
    this.contacts = this.toList(data.contacts).map((c: any) => ({ ...c }));
    this.contacts.forEach(c => { if (!c.countryCode) c.countryCode = '+91'; });
    
    this.loadProgressUpdates(data.id);
    this.loadAttachments(data.id);
    $('#leadModal').modal('show');

    this.setupMultiSelects(this.lead.value);
  }

  closeLead() {

      this.destroyMultiSelects();        // ← add

    $('#leadModal').modal('hide');
    this.lead.reset();
    this.currentLeadId = null;
    this.contacts = [];
    this.progressUpdates = [];
    this.attachments = [];
    this.pendingAttachment = null;
  }

  // ---- SAVE (top fields + address + contacts in one payload) ----
  upsertLead() {
    if (!this.lead.value.companyName?.trim()) {
      this.api.solidErrorMessage('Company Name is required');
      return;
    }
    this.isUploading = true;
    const isUpdate = !!this.lead.value.id;
    const url = isUpdate ? 'lead/update' : 'lead/create';

    const payload = { ...this.lead.getRawValue(), contacts: this.contacts };

    this.api.post(url, payload).subscribe({
      next: (res: any) => {
        this.isUploading = false;
        this.api.successMessage(isUpdate ? 'Updated Successfully..!' : 'Created Successfully..!');
        // keep modal open after first save of a new lead, so follow-ups/attachments can be added
        if (!isUpdate && res?.data?.id) {
          this.currentLeadId = res.data.id;
          this.lead.patchValue({ id: res.data.id });
        }

        $('#leadModal').modal('hide');
        
        this.loadLeads(false);
      },
      error: (err: any) => {
        this.isUploading = false;
        this.api.exceptionHandling(err);
        this.api.solidErrorMessage(err?.error?.message || err?.message || 'Something went wrong');
      }
    });
  }

  // ===================== CONTACTS (Main tab) =====================

  // ── Company Name: type-ahead from Company Master (a new prospect can still be typed in) ──
  companies: any[] = [];
  private pickedCompany = '';   // company whose details are already in the form
  loadCompanies() {
    this.api.post('company/getCompanies', {}).subscribe({
      next: (r: any) => this.companies = r?.data || [],
      error: () => this.companies = [],
    });
  }
  /** picking a company fills the address and adds its contact person from the company's default branch */
  onCompanyPicked(c: any) {
    if (!c) return;                                   // typed name not in the master: keep what was typed
    if (`${c.companyName}`.toUpperCase() === this.pickedCompany) return;   // same company: keep any edits
    this.pickedCompany = `${c.companyName}`.toUpperCase();
    const br = (c.branches || []).find((b: any) => b.isDefault) || (c.branches || [])[0] || {};
    const country = this.countries.find(x => x.toUpperCase() === `${br.country || ''}`.trim().toUpperCase()) || '';
    this.lead.patchValue({
      companyName: c.companyName,
      website: c.website || this.lead.value.website || '',
      address: br.address || '',
      city: br.city || '',
      state: br.state || '',
      country: country || this.lead.value.country || '',
      pinCode: br.pincode || br.pinCode || '',
    });
    const person = `${br.contactPerson || ''}`.trim();
    if (person && !this.contacts.some((x: any) => `${x.name || ''}`.trim().toUpperCase() === person.toUpperCase())) {
      this.contacts.push({ name: person, designation: '', countryCode: '+91', phone: br.phone || '', email: br.email || '', teamsId: '', keyPerson: !this.contacts.length });
    }
  }

  /** a JSON list that may arrive as an array or as text */
  private toList(v: any): any[] {
    if (Array.isArray(v)) return v;
    if (typeof v === 'string' && v.trim()) { try { const x = JSON.parse(v); return Array.isArray(x) ? x : []; } catch { return []; } }
    return [];
  }

  addContact() {
    this.contacts.push({
      name: '', designation: '', countryCode: '+91', phone: '',
      email: '', teamsId: '', keyPerson: false
    });
  }

  removeContact(i: number) {
    this.contacts.splice(i, 1);
  }

  onBusinessCardChange(event: any) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!this.currentLeadId) {
      this.api.solidErrorMessage('Save the lead first, then upload the business card.');
      return;
    }
    const fd = new FormData();
    fd.append('leadId', this.currentLeadId);
    fd.append('businessCard', file, file.name);
    this.api.post('lead/uploadBusinessCard', fd).subscribe({
      next: () => this.api.successMessage('Business card uploaded..!'),
      error: (err: any) => this.api.exceptionHandling(err)
    });
  }

  // ===================== PROGRESS UPDATES (Call Activity) =====================

  loadProgressUpdates(leadId: any) {
    this.api.post('lead/getUpdates', { leadId }).subscribe({
      next: (res: any) => { this.progressUpdates = res?.data || []; },
      error: (err: any) => this.api.exceptionHandling(err)
    });
  }

  openFollowUp(existing?: any) {
    if (!this.currentLeadId) {
      this.api.solidErrorMessage('Save the lead first, then add follow-ups.');
      return;
    }
    this.followUp.reset();
    if (existing) this.followUp.patchValue({ ...existing });
    this.followUp.patchValue({ leadId: this.currentLeadId });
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
  if (!v.leadId) {                                    // ← add this
    this.api.solidErrorMessage('Save the lead first, then add follow-ups.');
    return;
  }
  const isUpdate = !!v.id;
  const url = isUpdate ? 'lead/updateFollowUp' : 'lead/addFollowUp';
  this.api.post(url, v).subscribe({
    next: () => {
      this.api.successMessage(isUpdate ? 'Updated Successfully..!' : 'Saved Successfully..!');
      this.closeFollowUp();
      this.loadProgressUpdates(this.currentLeadId);
    },
    error: (err: any) => this.api.exceptionHandling(err)
  });
}


  // saveFollowUp() {
  //   const v = this.followUp.getRawValue();
  //   if (!v.followType || !v.contactPerson || !v.visitDate || !v.callActivity) {
  //     this.api.solidErrorMessage('Please fill all required fields (*)');
  //     return;
  //   }
  //   const isUpdate = !!v.id;
  //   const url = isUpdate ? 'lead/updateFollowUp' : 'lead/addFollowUp';
  //   this.api.post(url, v).subscribe({
  //     next: () => {
  //       this.api.successMessage(isUpdate ? 'Updated Successfully..!' : 'Saved Successfully..!');
  //       this.closeFollowUp();
  //       this.loadProgressUpdates(this.currentLeadId);
  //     },
  //     error: (err: any) => this.api.exceptionHandling(err)
  //   });
  // }

  // ===================== ATTACHMENTS =====================

  loadAttachments(leadId: any) {
    this.api.post('lead/getAttachments', { leadId }).subscribe({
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
    if (!this.currentLeadId) {
      this.api.solidErrorMessage('Save the lead first, then upload attachments.');
      return;
    }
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
        this.loadAttachments(this.currentLeadId);
        const ok = files.length - failed.length;
        if (ok) this.api.successMessage(`${ok} file${ok > 1 ? 's' : ''} uploaded`);
        if (failed.length) this.api.solidErrorMessage(`Not uploaded: ${failed.join('; ')}`);
        return;
      }
      const f = files[i];
      const fd = new FormData();
      fd.append('leadId', this.currentLeadId);
      fd.append('file', f, f.name);
      this.api.post('lead/uploadAttachment', fd).subscribe({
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
    this.api.post('lead/deleteAttachment', { id }).subscribe({
      next: () => this.loadAttachments(this.currentLeadId),
      error: (err: any) => this.api.exceptionHandling(err)
    });
  }

  // ===================== PAGINATION =====================

  getTotalPages(): number {
    return Math.ceil((+this.config.totalItems || 0) / (+this.config.limit || 10));
  }

  getPages(): number[] {
    const total = this.getTotalPages();
    return Array.from({ length: total }, (_, i) => i + 1);
  }

  pageChanged(page: number) {
    if (page < 1 || page > this.getTotalPages()) return;
    this.config.currentPage = page;
    this.loadLeads(true);
  }

  // ===================== DELETE =====================

  deleteLead(id: any) { this.deleteId = id; $('#modaldemo1').modal('show'); }

  cancelDelete() { $('#modaldemo1').modal('hide'); this.deleteId = null; }

  confirmDelete() {
    if (!this.deleteId) return;
    this.api.post('lead/update', { id: this.deleteId, status: 2 }).subscribe({
      next: () => {
        $('#modaldemo1').modal('hide');
        this.api.successMessage('Moved to Recycle Bin!');
        this.deleteId = null;
        this.loadLeads(false);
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
    this.leads.forEach((x: any) => this.selectedIds.add(Number(x.id)));
  }

  isAllSelected(): boolean {
    if (!this.leads?.length) return false;
    return this.leads.every((x: any) => this.selectedIds.has(Number(x.id)));
  }

  openDeleteSelected() {
    if (!this.selectedIds.size) return;
    this.deleteIds = Array.from(this.selectedIds);
    $('#bulkDeleteModal').modal('show');
  }

  cancelBulkDelete() {
    $('#bulkDeleteModal').modal('hide');
    this.deleteIds = [];
  }

  confirmBulkDelete() {
    if (!this.deleteIds.length) return;
    this.api.post('lead/bulkUpdate', { ids: this.deleteIds, status: 2 }).subscribe({
      next: () => {
        $('#bulkDeleteModal').modal('hide');
        this.api.successMessage('Moved to Recycle Bin!');
        this.selectedIds.clear();
        this.deleteIds = [];
        this.loadLeads(false);
      },
      error: (err: any) => this.api.exceptionHandling(err)
    });
  }



openConvert(lead: any) {
  this.convertLead = lead;
  $('#convertModal').modal('show');
}

cancelConvert() {
  $('#convertModal').modal('hide');
  this.convertLead = null;
}

confirmConvert() {
  if (!this.convertLead) return;
  this.api.post('lead/convertToEnquiry', { leadId: this.convertLead.id }).subscribe({
    next: () => {
      $('#convertModal').modal('hide');
      this.api.successMessage('Converted to enquiry!');
      this.convertLead = null;
      this.loadLeads(false);
      this.router.navigate(['/enquiry']);
    },
    error: (err: any) => this.api.exceptionHandling(err)
  });
}



exportExcel() {
  // export selected rows; if none selected, export everything currently loaded
  const source = this.selectedIds.size
    ? this.leads.filter(x => this.selectedIds.has(Number(x.id)))
    : this.leads;

  if (!source.length) { this.api.solidErrorMessage('No leads to export'); return; }

  // flatten to the columns you want in the sheet
  const rows = source.map((x, i) => ({
    'S.No':          i + 1,
    'Company Name':  x.companyName || '',
    'Prospect':      x.prospect || '',
    'Sales Contact': x.salesContact || '',
    'Lead Source':   x.leadSource || '',
    'Cargo Type':    x.cargoType || '',
'Applicable To': Array.isArray(x.applicableTo) ? x.applicableTo.join(', ') : (x.domesticOverseas || x.applicableTo || ''),
'Service Type':  Array.isArray(x.serviceType) ? x.serviceType.join(', ') : (x.serviceType || ''),
    'Country':       x.country || '',
    'City':          x.city || '',
    'Website':       x.website || '',
    'Contacts':      this.toList(x.contacts)
                        .map((c: any) => `${c.name || ''} (${c.countryCode || ''} ${c.phone || ''}, ${c.email || ''})`)
                        .join('; '),
    'Next Followup': x.nextFollowupDate ? new Date(x.nextFollowupDate).toLocaleDateString('en-GB') : '',
    'Created Date':  x.createdAt ? new Date(x.createdAt).toLocaleDateString('en-GB') : '',
    'Status':        x.status == 1 ? 'Open' : x.status == 0 ? 'Closed' : x.status == 3 ? 'Enq Converted' : '',
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Leads');
  const stamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `Leads_${stamp}.xlsx`);
}


toggleMulti(control: string, value: string) {
  const arr: string[] = Array.isArray(this.lead.value[control]) ? [...this.lead.value[control]] : [];
  const idx = arr.indexOf(value);
  idx > -1 ? arr.splice(idx, 1) : arr.push(value);
  this.lead.patchValue({ [control]: arr });
}

isMultiSelected(control: string, value: string): boolean {
  const arr = this.lead.value[control];
  return Array.isArray(arr) && arr.includes(value);
}





private ensureSelect2(): Promise<void> {
  return new Promise<void>((resolve) => {
    // already loaded?
    if ($ && $.fn && typeof $.fn.select2 === 'function') return resolve();

    // css (once)
    if (!document.getElementById('select2-css')) {
      const link = document.createElement('link');
      link.id = 'select2-css';
      link.rel = 'stylesheet';
      link.href = 'https://cdn.jsdelivr.net/npm/select2@4.1.0-rc.0/dist/css/select2.min.css';
      document.head.appendChild(link);
    }

    // js — attaches to the global jQuery (same one bootstrap modals use)
    const existing = document.getElementById('select2-js') as HTMLScriptElement | null;
    if (existing) { existing.addEventListener('load', () => resolve()); return; }

    const s = document.createElement('script');
    s.id = 'select2-js';
    s.src = 'https://cdn.jsdelivr.net/npm/select2@4.1.0-rc.0/dist/js/select2.min.js';
    s.onload = () => resolve();
    s.onerror = () => { console.error('Failed to load Select2'); resolve(); };
    document.body.appendChild(s);
  });
}


private initSelect2(ref: ElementRef, control: string, value: any) {
  if (!ref?.nativeElement) return;
  const el = $(ref.nativeElement);

  if (el.hasClass('select2-hidden-accessible')) el.select2('destroy');   // avoid double-init

  el.select2({
    width: '100%',
    placeholder: '---SELECT---',
    dropdownParent: $('#leadModal'),   // keeps the dropdown above the modal
    closeOnSelect: false,
  });

  // normalize incoming value (array | JSON string | single string)
  let v = value;
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch { v = v ? [v] : []; } }
  v = Array.isArray(v) ? v : [];

  el.val(v).trigger('change');
  this.lead.patchValue({ [control]: v });

  // sync every user change back into the form
  el.off('change.sync').on('change.sync', () => {
    this.lead.patchValue({ [control]: el.val() || [] });
  });
}

private async setupMultiSelects(preset?: any) {
  await this.ensureSelect2();
  if (typeof $.fn?.select2 !== 'function') return;   // still not there → bail, keep native select
  setTimeout(() => {
    
    this.initSelect2(this.serviceSelectRef, 'serviceType', preset?.serviceType || []);
    this.initSelect2(this.applicableSelectRef, 'applicableTo', preset?.applicableTo || []);
  }, 0);
}

private destroyMultiSelects() {
  [this.serviceSelectRef, this.applicableSelectRef].forEach((ref) => {
    const el = ref?.nativeElement && $(ref.nativeElement);
    if (el && el.hasClass('select2-hidden-accessible')) el.select2('destroy');
  });
}



}