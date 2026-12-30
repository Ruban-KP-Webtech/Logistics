# Logistics Mobile (React Native / Expo)

Mobile version of the Logistics admin panel (`../admin`, Angular). It talks to the
**same Express backend** (`../backend`) with the same endpoints — the backend is
not changed. Structure and conventions follow `KP Webtech/quotation-app`.

- Expo SDK 58 · React Native 0.88 · React 19 · TypeScript (strict)
- expo-router (file-based navigation), zustand (state), expo-secure-store (session)
- Analysis and web → mobile mapping: [`docs/ANALYSIS.md`](docs/ANALYSIS.md)

## Setup

Requirements: Node 20+ (LTS), npm, and either the **Expo Go** app on a phone
(same Wi-Fi as your computer) or an Android emulator / iOS simulator.

```bash
cd mobile-app
npm install
npm start            # Metro + QR code; scan it with Expo Go
```

Other commands:

| Command | What it does |
|---|---|
| `npm run android` / `npm run ios` | Start and open on an emulator / simulator |
| `npm run web` | Run in a browser (react-native-web) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | `expo lint` (ESLint, `eslint-config-expo`) |
| `npx expo export --platform android` | Production JS bundle (build check) |
| `npm run build:android` | EAS build, `preview` profile (APK) — needs an EAS project, see below |

## API address (environment)

There is no `.env` file for the app — the addresses live in **`src/config/env.ts`**,
the same way `admin/src/environments/environment*.ts` does it on the web.

| Setting | Value |
|---|---|
| `PROD_BASE_URL` / `PROD_AUTH_URL` | `https://blue-termite-823409.hostingersite.com/n1/` and `/n1/api/` — used by release builds |
| `LOCAL_BASE_URL` / `LOCAL_AUTH_URL` | `http://localhost:2821/n1/` and `/n1/api/` — used in development |
| `DEV_PORT` | `2821` (backend `PORT`) |
| `USE_PROD_API_IN_DEV` | `false` — set `true` to point a dev build at production |
| `MANUAL_LAN_IP` | `null` — set e.g. `"192.168.1.5"` if auto-detection fails |
| `REMOTE_PUSH_ENABLED` | `false` — see *Notifications* |
| `SESSION_MAX_MS` | 12 hours, then the user must sign in again |

**Local backend on a real phone:** a phone can't reach `localhost` (that is the
phone itself). In Expo Go the app automatically swaps `localhost` for your
computer's LAN IP (the one that served the bundle), keeping port 2821. Start the
backend (`cd ../backend && node index.js`) and make sure port 2821 is allowed
through the Windows firewall. Emulators and the web build use `localhost` as is
(Android emulator: set `MANUAL_LAN_IP = "10.0.2.2"`).

Release builds allow plain `http://` (`android.usesCleartextTraffic`) only so a
local backend can be tested; production uses https.

## Sign-in and permissions

- `POST /n1/api/login-admin` with email **or** phone + password. The JWT is sent raw
  in the `Authorization` header on every request (same as the web).
- Main admin (`is_admin = 1`) sees every screen. Other employees see only the pages
  the admin ticked for them (**More → Employees → Allowed Pages**, stored in the
  employee's `permissions` exactly like the web's Tagify list).
- Any 401 signs the user out. Sessions end after 12 hours.
- **Forgot password** calls `auth/password/forgot` (the backend route; the web's
  `password/forgot` call 404s). **Reset** is done in the app: paste the link from
  the email (or open `logistics://reset-password?token=…`) and choose a new password.

## Screens

| Tab / menu | Web page |
|---|---|
| Dashboard | `/home` |
| Leads · Enquiries · Quotations (tabs) | `/leads`, `/enquiry`, `/quotation` — list, filters, form tabs, follow-ups, attachments, business card, convert, versions + charges + contract rates, print / PDF |
| Alerts (tab) | in-app notifications (see below) |
| More → Buy Rate Master | `/buy-rate-master` |
| More → Export Contracts / Booking / Billing / Bill of Lading | `/exp-contract`, `/exp-booking`, `/exp-billing`, `/exp-bill-of-lading` |
| More → Companies, Port / Vessel / Charge types / Dropdown options | `/companies`, master CRUD pages |
| More → Logs · Employees · Recycle Bin · My Profile | `/logs`, `/employees`, `/recycle-bin` |

Not ported: the "Coming Soon" pages (Airway Bill, Shipping Bill, Import ×3,
Accounts, Administrator), Old Export Booking, and Excel exports. Rich-text
fields are plain multi-line text.

## Notifications

The backend has **no notification or push endpoints** (the web header's
`unreadCount` / `markAllRead` calls 404) and it must not be changed, so:

- **Alerts tab** — built on the phone from data the user can already read: lead /
  enquiry / quotation follow-ups due today or overdue, and export contracts that
  expire within 7 days. Read state is kept on the phone. Refreshes every 5 minutes
  and when the app comes back to the foreground.
- **Push reminders** — local notifications scheduled on the phone at 09:30 on each
  upcoming follow-up date (like the backend's daily follow-up email). Tapping one
  opens the right list. Works today, in Expo Go and in builds.
- **Server push** (messages sent by the backend while the app is closed) is wired
  but switched off (`REMOTE_PUSH_ENABLED = false`). It needs, on the backend,
  `POST push/register { token, platform, device_name }`, `POST push/unregister { token }`
  and code that sends to the Expo push service — plus an EAS project id and
  `google-services.json` (FCM) for Android builds.

## Building with EAS

`eas.json` is the reference project's. Before the first build:

1. `npm i -g eas-cli && eas login`
2. `eas init` — creates the EAS project and writes `extra.eas.projectId` into `app.json`
3. `npm run build:android`

App identity used: name **Logistics**, bundle id / package **`com.logistics.admin`**,
scheme **`logistics`**, icons from `admin/src/assets/images/brand-logos`.

## Folder layout

```
src/
  app/                 expo-router screens
    (auth)/            login, forgot-password, reset-password
    (tabs)/            dashboard, leads, enquiries, quotations, notifications
      more/            menu + every other module, masters/[key]
  api/                 one module per backend area (client.ts = fetch wrapper)
  components/
    ui/                fields, pickers, kit (cards, tabs, modals, buttons), ListScreen
    shared/            follow-ups, attachments, company / port pickers, guards
    sales/ exports/    module forms
  config/env.ts        API addresses and app settings
  lib/                 storage, upload, print, billing maths, notifications, menu
  store/               zustand: auth, toast, notifications
  theme/               light / dark tokens
```
