# Logistics Admin → React Native — Phase 1 Analysis

_Generated 2026-12-02. Source read-only: `navami-new/admin` (Angular 18 SSR) + `navami-new/backend` (Express/Sequelize). RN conventions: `KP Webtech/quotation-app`._

> **Status: Phase 1 approved; Phase 2/3 done. Decisions taken after review are in §11.**

---

## 1. What the source is

| Part | Tech | Notes |
|---|---|---|
| `admin/` | Angular 18 standalone components, SSR (`@angular/ssr`), Bootstrap 5 + jQuery modals, ngx-toastr, ng-select, ApexCharts, Quill/TinyMCE/Jodit/CKEditor, xlsx, html2pdf/jsPDF | A freight-forwarding / logistics ERP admin panel (product name: Logistics). Brand colour: `styles.scss` declares `--primaryRGB: 139,32,57`, but `app.component.ts` overrides it at runtime with **`1,104,221` = #0168dd** — the app uses #0168dd. Logo `assets/images/brand-logos/brand-logo.webp`. |
| `backend/` | Express, Passport (local + JWT), Sequelize (MySQL), multer uploads, nodemailer, a daily cron job | Mounted at `/n1` (data) and `/n1/api` (auth). Static files at `/n1/public`. |
| `mobile-app/` | — | Was empty. Output target. |

Environment (`admin/src/environments/*.ts`):
- Active: `baseurl = http://localhost:2821/n1/`, `authurl = http://localhost:2821/n1/api/`
- Commented-out (likely prod): `https://blue-termite-823409.hostingersite.com/n1/` and `/n1/api/`

---

## 2. Routes / pages (from `app.routes.ts` + sidebar)

All routes except auth use `AuthGuardService` with `data.module` = permission key.

| Group | Route | Component | State | Size (ts/html) |
|---|---|---|---|---|
| Auth | `/login`, `/` | LoginPage | Real | small |
| Auth | `/forget-password` | ForgetPassword | Real | small |
| Auth | `/reset-password?token=` | ResetPassword | Real | small |
| Auth | `**` | PageNotFound | Static | — |
| Dashboard | `/home` | HomePage | Real – derived client-side from leads/enquiries/quotations lists, FY selector, ApexCharts | 9 KB / 8 KB |
| Sales | `/leads` | Leads | Real – list, filters, modal with tabs **Main / Progress Updates / Attachments**, contacts grid, business-card upload, bulk update, convert → enquiry | 34 KB / 41 KB |
| Sales | `/enquiry` | Enquiry | Real – list, filters, tabs **Enquiry Main / Progress Updates / Attachments**, container rows, convert → quotation, export | 33 KB / 46 KB |
| Sales | `/quotation` | Quotation | Real – tabs **Main / Progress Updates / Attachments / History**, versions with charge line items (buy/sell/ex-rate/GST), clone, copy previous, get rates from contract, buy rates | 64 KB / 77 KB |
| Sales | `/buy-rate-master` | BuyRateMaster | Real – list + charge lines | 9 KB / 17 KB |
| Export | `/exp-contract` | ExpContract | Real – contracts with rate lines, validity presets, Excel | 9 KB / 14 KB |
| Export | `/exp-booking` | Export | Real – **very large**: 13 tabs (Main, Commercial Invoice, Shipping Bill, Description, Container, BL, Transport, Internal Docs, Trans‑Shipment, Emails, Rate [Selling/Purchase/Provisional/Voucher], Remarks, History), ~220 bound fields | **99 KB / 175 KB** |
| Export | `/old-exp-booking` | OldExport | Legacy, not in sidebar | — |
| Export | `/exp-billing` | ExpBilling | Real – bills list, bill editor, finalize/cancel/print, history | 39 KB / 42 KB |
| Export | `/exp-bill-of-lading` | ExpBillLanding | Real – BL list/editor, tabs BL MAIN / CONTAINER / BL DESCRIPTION / HISTORY, confirm/revert, preview/XLS | 40 KB / 41 KB |
| Export | `/exp-airway-bill`, `/exp-shipping-bill` | — | **"Coming Soon" placeholder** | — |
| Import | `/imp-booking`, `/imp-bill-entry`, `/imp-billing` | — | **"Coming Soon" placeholder** | — |
| Masters | `/companies` | CompanyMaster + CompanyForm | Real – companies with branches, Domestic(GSTIN)/Overseas(VAT) | |
| Masters | `/port-master`, `/vessel-master`, `/export-charge-types`, `/quotation-charge-types`, `/dropdown-options` | MasterCrud (config-driven, `master-configs.ts`) | Real – generic list/create/update/delete | |
| Admin | `/accounts`, `/administrator` | — | **"Coming Soon" placeholder** | — |
| Admin | `/employees` | Employees | Real – list, create/update (FormData), delete, page permissions | |
| Admin | `/logs` | ActivityLogs | Real – filterable log list | |
| Admin | `/recycle-bin` | RecycleBin | Real – restore / purge / empty | |

Layout: header (profile, theme toggle, notification bell polling, logout modal), sidebar (menu above), footer.

---

## 3. Auth flow

1. `POST {authurl}login-admin` body `{ email, password }` (email **or phone** accepted by backend).
2. Response `{ status:1, message, user, token }`; token is a JWT (7-day expiry), payload `{ id, loginType:'EMPLOYEE', is_admin, role, email }`.
3. Web stores in `localStorage`: `token`, `stmuser` (user JSON), `is_admin`, `accountType` (`MAIN_ADMIN` if `is_admin==1`, else `SUB_ADMIN`).
4. Every request sends header **`Authorization: <raw token>`** (no `Bearer`). Backend `appUtil.decodeToken` accepts both.
5. Guard: no token/user → `/login`. `home`, `dashboard`, `profile` always allowed. `is_admin==1` → all. Otherwise `user.permissions` (JSON string or object) must have `[module] === true`.
6. Post-login redirect: MAIN_ADMIN → `/home`; SUB_ADMIN → `/leads`.
7. 401 on login → "Unauthorized, Invalid Credentials". Server-side, each controller re-checks `hasPermission(me, key)` → 401/403.
8. Forgot password → backend emails a link to `FRONTEND_URL/reset-password?token=…` (1-hour JWT).

---

## 4. API inventory (backend `routes/*.js`, all **POST** unless noted, JSON body)

Base: `{BASE}` = `…/n1/`, `{AUTH}` = `…/n1/api/`. Standard response: `{ status: 1|0, message?, data?, count? }`. Lists take `{ limit, offset, …filters }` (web also sends `currentPage`).

**Auth** (`{AUTH}`): `login-admin`, `auth/password/forgot {email}`, `auth/password/reset`, `auth/password/change`

**Masters**: `master/getMasters` (returns `data.{leadSources,cargoTypes,serviceTypes,templates,…}`), `master/addMaster`, `master/updateMaster`, `master/deleteMaster`, `master/listOptions`

**Logs**: `log/getLogs`, `log/view` (records "opened/previewed/printed")

**Employees**: `employee/list`, `employee/create` (multipart FormData), `employee/update` (multipart), **`DELETE employee/delete/:id`**

**Leads**: `lead/getLeads`, `lead/create`, `lead/update`, `lead/bulkUpdate`, `lead/uploadBusinessCard` (multipart field `businessCard`), `lead/getUpdates`, `lead/addFollowUp`, `lead/updateFollowUp`, `lead/getAttachments`, `lead/uploadAttachment` (multipart field `file`), `lead/deleteAttachment`, `lead/convertToEnquiry`, `lead/runFollowupReminders`

**Enquiries**: `enquiry/getEnquiries`, `create`, `update`, `bulkUpdate`, `uploadBusinessCard`, `getUpdates`, `addFollowUp`, `updateFollowUp`, `getAttachments`, `uploadAttachment`, `deleteAttachment`; `get-lead`

**Quotations**: `quotation/convertFromEnquiry`, `getQuotations`, `create`, `update`, `bulkUpdate`, `getVersions`, `addVersion`, `updateVersion`, `getUpdates`, `addFollowUp`, `updateFollowUp`, `getAttachments`, `uploadAttachment`, `deleteAttachment`; `get-enquiry`

**Quotation charge types**: `chargeType/getChargeTypes`, `create`, `update`

**Buy rates**: `buyrate/getBuyRates`, `create`, `update`, `bulkUpdate`

**Export booking**: `expBooking/getBookings`, `getBooking`, `getHistory`, `uploadFile`, `create`, `update`, `bulkUpdate`, `getRatesFromQuotation`

**Export charge types**: `expChargeType/getChargeTypes`, `create`, `update`, `delete`

**Vessels**: `vessel/getVessels`, `create`, `update`, `delete`

**Export contracts**: `expContract/getContracts`, `create`, `update`, `delete`, `forQuotation`

**Ports**: `port/search`, `port/used`, `port/list`, `port/create`, `port/update`, `port/delete`

**Companies**: `company/getCompanies`, `getCompany`, `create`, `update`, `delete`

**Export bills**: `expBill/createFromBooking`, `newFromBooking`, `getBookingRates`, `getBills`, `getBill`, `update`, `finalize`, `markPrinted`, `cancel`, `delete`, `getHistory`

**Bill of Lading**: `expBl/createFromBooking`, `getBls`, `getBl`, `update`, `confirm`, `revertToDraft`, `refreshFromBooking`, `delete`, `getHistory`

**Recycle bin**: `recycle/getBin`, `restore`, `purge`, `emptyBin`

**Files**: `GET /n1/public/...` (static uploads)

### Mismatches found between web and backend (do not affect backend; RN must pick one)
| Web call | Resolves to | Backend route | Result |
|---|---|---|---|
| `postAuth('password/forgot')` | `/n1/api/password/forgot` | `/n1/api/auth/password/forgot` | **404 – forgot password is broken on web** |
| `postAuth('password/reset')` | `/n1/api/password/reset` | `/n1/api/auth/password/reset` | **404** |
| `notification: post('unreadCount')`, `post('markAllRead')` | `/n1/unreadCount` | — none — | **404 – header bell can't work** |
| Login redirect order list (`brands`, `products`, `coupons`…) | — | — | Leftover from another project; unused for SUB_ADMIN |

---

## 5. Screen → API map

| Screen | APIs |
|---|---|
| Login | `login-admin` |
| Forgot / Reset | `auth/password/forgot`, `auth/password/reset` (see §4 mismatch) |
| Dashboard | `lead/getLeads`, `enquiry/getEnquiries`, `quotation/getQuotations` (counts, today follow-ups, Hot/Warm/Cold split, FY filter) |
| Leads | `lead/*`, `master/getMasters`, `master/addMaster`, `company/getCompanies` |
| Enquiries | `enquiry/*`, `get-lead`, `master/getMasters`, `master/addMaster`, `quotation/convertFromEnquiry` |
| Quotations | `quotation/*`, `get-enquiry`, `chargeType/*`, `company/getCompanies`, `expContract/forQuotation`, `vessel/getVessels`, `master/*` |
| Buy Rate Master | `buyrate/*`, `master/getMasters` |
| Export Contracts | `expContract/*`, `chargeType/getChargeTypes`, `company/getCompanies` |
| Export Booking | `expBooking/*`, `expBill/createFromBooking`, `expBill/newFromBooking`, `expBl/createFromBooking`, `expChargeType/*`, `vessel/*`, `company/getCompanies`, `master/getMasters`, `log/view`, `port/search`, `port/used` |
| Export Billing | `expBill/*`, `expBooking/getRatesFromQuotation`, `company/getCompanies`, `log/view` |
| Bill of Lading | `expBl/*`, `vessel/*`, `company/getCompanies`, `log/view` |
| Companies | `company/*` |
| Port / Vessel / Exp. charge / Quot. charge / Dropdown options | config-driven (`port/*`, `vessel/*`, `expChargeType/*`, `chargeType/*`, `master/listOptions|addMaster|updateMaster|deleteMaster`) |
| Employees | `employee/list|create|update`, `DELETE employee/delete/:id` |
| Activity Logs | `log/getLogs`, `employee/list` |
| Recycle Bin | `recycle/*` |

---

## 6. Component / service inventory (web)

- **Services**: `ApiService` (get/post/postAuth/delete/getBlob/postBlob + toasts), `AuthGuardService`, `StorageService` (localStorage), `NotificationService` + `NotificationCountService` (broken endpoints), `CustomToastService`, `EventBusService` (profileUpdated$), `billing-util.ts` (bill calculations), `unit-options.ts`, `AutoCompleteDirectiveService`, `TooltipService`.
- **Shared components**: `CompanyPicker`, `CompanyForm` (company + branches), `PortPicker` (UN/LOCODE search), `BookingPicker`, `CustomToastr`.
- **Layouts**: Header, Sidebar, Footer.
- **Web-only features**: jQuery Bootstrap modals, ApexCharts, rich-text editors (Quill/TinyMCE/Jodit/CKEditor), Excel export (`xlsx`), PDF/print previews (html2pdf/jsPDF/window.print), datalist autocompletes, ng-select, idle auto-logout in `app.component.ts`.

---

## 7. RN reference conventions (`quotation-app`) — to be copied exactly

| Area | Convention |
|---|---|
| Stack | **Expo SDK 58**, RN 0.88, React 19.3, TypeScript strict, React Compiler + typed routes on |
| Navigation | **expo-router** (file-based, built on React Navigation). `src/app/_layout.tsx` root (auth gate), `(auth)/login.tsx`, `(tabs)/_layout.tsx` bottom tabs with permission-gated `href`, `(tabs)/more/` stack with `index.tsx` menu list + screens + `[slug].tsx` fallback |
| Menu | `src/lib/menu.ts` – `MENU[]` mirrors web sidebar, `visibleMenu(isAdmin, permissions)` |
| State | **zustand** stores: `authStore` (hydrate/signIn/signOut/can/session age), `toastStore`, `notificationStore` |
| API | `src/api/client.ts` – fetch wrapper, raw `Authorization` token, timeout, `ApiError`, 401 handler, `api.get/post/postAuth/del/postForm`; one module per domain `src/api/<domain>.ts` with typed functions |
| Config | `src/config/env.ts` – PROD urls, dev LAN-IP auto-swap, `REQUEST_TIMEOUT_MS`, `SESSION_MAX_MS` |
| Storage | `src/lib/storage.ts` – **expo-secure-store** for token/user/isAdmin/loginTime |
| Forms | Plain `useState` + manual validation inside `components/<domain>/<X>FormModal.tsx`; shared inputs in `components/ui/fields.tsx` (TextField, Select sheet, DateField), `DatePickerSheet`, `KeyboardAwareScroll`, `ConfirmDialog`. **No react-hook-form.** |
| Lists | `FlatList` + pull-to-refresh, debounced search (`useDebounce`), status chips, page-size + paging, loading / error / empty states |
| Theme | `src/theme/tokens.ts` (light/dark semantic tokens), `ThemeProvider`, `status.ts` (status → colour), `ThemeToggle` |
| Files | `expo-image-picker`, `expo-document-picker`, `lib/upload.ts`; printing via `expo-print` + `expo-sharing` (`lib/*Print.ts`) |
| Other | `expo-notifications` push, EAS build profiles, `@expo/vector-icons` Ionicons |

---

## 8. Web → RN mapping

| Web | RN |
|---|---|
| Angular routes + `AuthGuard` | expo-router groups; root `_layout` redirects by `authStore.status`; tab/menu `href` hidden via `can(module)`; screen-level guard renders "No access" |
| Sidebar | Bottom tabs (Dashboard, Leads, Enquiries, Quotations, More) + `More` list from `menu.ts` |
| Bootstrap modals (jQuery) | Full-screen `Modal` form components (`*FormModal.tsx`) with in-modal segmented tabs |
| Reactive / template forms | `useState` form objects + validate-on-save (reference convention) |
| `ApiService` | `src/api/client.ts` + `src/api/{auth,leads,enquiries,quotations,buyRates,contracts,bookings,bills,bls,companies,masters,ports,vessels,chargeTypes,employees,logs,recycle}.ts` |
| `localStorage` | `expo-secure-store` via `lib/storage.ts` |
| ngx-toastr | `toastStore` + `<Toast/>` |
| ng-select / datalist / PortPicker / CompanyPicker | Searchable bottom-sheet `Select` (fields.tsx) with remote search |
| Date inputs | `DateField` → `DatePickerSheet` (`@react-native-community/datetimepicker`) |
| File input / business card | `expo-image-picker` (camera/gallery) + `expo-document-picker` → `api.postForm` |
| Attachment view (`/n1/public/...`) | `expo-web-browser` / `Linking.openURL` |
| ApexCharts on dashboard | Simple native bars/tiles (like reference `StatTile`) — no chart lib |
| Print / PDF preview | `expo-print` + `expo-sharing` HTML templates |
| Excel export (`xlsx`) | Not ported (see questions) |
| Rich-text editors | Plain multiline `TextInput` (see questions) |
| Idle logout (web) | Reference keeps 12 h session cap, no idle logout |
| Tables with many columns | Card rows showing key columns; detail opens editor |

---

## 9. Open questions (need your answer before Phase 2)

1. **Live site URL** – not provided and not determinable from the code (the only hosted URL, `blue-termite-823409.hostingersite.com/n1/`, is the API; `FRONTEND_URL` is in backend `.env` which I did not read for secrets). Please share the URL and a test login (or confirm I should skip live-site review).
2. **Screenshots** – none were attached. Please attach them, or confirm screen design should follow the reference app's style with Navami brand colour #8B2039.
3. **Production API base URL** – use `https://blue-termite-823409.hostingersite.com/n1/` (+ `/n1/api/`)? Local dev port is 2821.
4. **Scope** – the web is a desktop ERP. Which modules go in the mobile app? Suggested split:
   - **Full**: Login/forgot/reset, Dashboard, Leads, Enquiries, Quotations (view + follow-ups + attachments + status; version line-item editing simplified), Companies, Employees, Activity Logs, Recycle Bin, simple masters (Port, Vessel, Charge types, Dropdown options), Buy Rate Master, Export Contracts.
   - **Read-only / light edit**: Export Booking (list, Main tab view, status, history), Export Billing (list, view, finalize/cancel/print), Bill of Lading (list, view, confirm/revert).
   - **Omit**: "Coming Soon" pages (Airway Bill, Shipping Bill, Import ×3, Accounts, Administrator), Old Export Booking.
   - Is full editing of the 13-tab Export Booking needed on mobile?
5. **Forgot/Reset password** – web calls wrong URLs (404). RN should call the **backend-correct** `auth/password/forgot` / `auth/password/reset` — OK? Also, the reset link emails a web URL; should the mobile app handle reset links (deep link), or only "forgot" (user completes reset on web)?
6. **Notifications** – `unreadCount` / `markAllRead` don't exist in backend. Drop the bell, or keep a placeholder? Push notifications (reference has `expo-notifications`) – backend has no push-token endpoint, so I plan to **exclude push**. OK?
7. **Forms library** – your brief mentions react-hook-form, but the reference uses plain `useState`. I plan to follow the reference (rule: "use reference conventions exactly"). Confirm.
8. **Excel export / print / PDF** – port print previews (quotation, bill, BL) via expo-print, and skip Excel? Or skip all print for v1?
9. **Rich-text fields** (Quill/TinyMCE in quotation/booking) – plain text acceptable on mobile?
10. **App identity** – app name, slug, scheme, bundle id/package (e.g. `com.logistics.admin`?), icon/splash (use `brand-logo.webp`?), EAS project id. I will not reuse the reference's `com.ruby21.quotationapp` / EAS id.
11. **Sub-admin landing** – web sends SUB_ADMIN to `/leads` regardless of permissions. Keep, or land on first permitted tab?
12. **Session** – web has idle auto-logout; reference uses 12-hour cap only. Which?
13. **`mobile-app` sits inside the SOURCE folder.** I will write only inside it, but the Angular/backend `.gitignore`/tooling are unaffected. Confirm you're fine with `node_modules` being installed there in Phase 3 (it's inside SOURCE's tree).

---

## 10. Proposed Phase 2 file layout (mirrors reference)

```
mobile-app/
  app.json  eas.json  package.json  tsconfig.json  .gitignore  README.md  docs/ANALYSIS.md
  assets/images/            (logo, icon, splash)
  src/
    app/_layout.tsx  index.tsx
    app/(auth)/_layout.tsx login.tsx forgot-password.tsx
    app/(tabs)/_layout.tsx dashboard.tsx leads.tsx enquiries.tsx quotations.tsx
    app/(tabs)/more/_layout.tsx index.tsx [slug].tsx buy-rates.tsx contracts.tsx
         bookings.tsx bills.tsx bls.tsx companies.tsx masters/[key].tsx employees.tsx logs.tsx recycle-bin.tsx profile.tsx
    api/ client.ts auth.ts leads.ts enquiries.ts quotations.ts ... (one per domain, §8)
    components/ui/ fields.tsx ConfirmDialog.tsx DatePickerSheet.tsx KeyboardAwareScroll.tsx ThemeToggle.tsx
               CompanyPicker.tsx PortPicker.tsx Tabs.tsx ListScreen pieces
    components/<domain>/ *FormModal.tsx, FollowUps.tsx, Attachments.tsx
    config/env.ts  lib/ storage.ts menu.ts format.ts upload.ts useDebounce.ts
    store/ authStore.ts toastStore.ts
    theme/ tokens.ts ThemeProvider.tsx status.ts
```

---

## 11. Decisions after review (2026-12-02)

| # | Question | Decision |
|---|---|---|
| 1 | Live site | None available. No live-site comparison. |
| 2 | Screenshots | None provided. Layout follows the reference app; brand colour and logo from the web. |
| 3 | API | Production `https://blue-termite-823409.hostingersite.com/n1/`; local `http://localhost:2821/n1/`. |
| 4 | Scope / access | All working modules. Main admin sees everything; the admin grants pages to employees (Employees → Allowed Pages). |
| 5 | Password reset | Uses the backend's real routes (`auth/password/forgot`, `auth/password/reset`); reset done in the app. |
| 6 | Notifications | Wanted, incl. push. Backend has no endpoints and may not change → in-app list + local push reminders built on the phone; server push wired behind `REMOTE_PUSH_ENABLED`. |
| 7 | Forms | Plain `useState`, as in the reference (no react-hook-form). |
| 8 | Print / Excel / rich text | Print + PDF via expo-print; no Excel; rich text as plain text. |
| 9 | App identity (updated 2026-12-03) | Logo/icons from `admin/src/assets/images/brand-logos`; name Logistics, id `com.logistics.admin`, scheme `logistics`. |
| 10 | Landing / session | Sub-admin lands on Leads (if allowed); 12-hour session cap, no idle logout. |
| 11 | node_modules | Allowed inside `mobile-app`. |

> **2026-12-03:** the product is not called Navami (that is only the folder name). App name **Logistics**, slug `logistics`, scheme `logistics`, id `com.logistics.admin`.
