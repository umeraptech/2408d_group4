# LuxuryStay HMS — User Guide

LuxuryStay is a hotel management system with three portals:

| Portal | Who | Entry |
|---|---|---|
| Public site | Visitors | `/`, `/rooms`, `/restaurant`, `/news`, `/about`, `/contact` |
| Guest portal | Registered guests | `/guest/*` (dashboard, bookings, profile) |
| Staff dashboard | Admin + staff | `/dashboard/*` |

## 1. Accounts & sign-in

- **Guests** self-register at `/register` with email + password. Registration
  requires ticking the **data-processing consent** box (GDPR); marketing email
  consent is optional. A 6-digit verification code is emailed — enter it at
  `/verify-email` before your first sign-in. Gmail addresses may also sign in
  with **Google** (`@gmail.com` only, auto-verified).
- Passwords must be at least 8 characters with upper/lowercase, a number and a
  symbol. Forgotten password → `/forgot-password` (reset link/token by email).
- **Staff** accounts are created by an admin under **Dashboard → Staff**
  (sub-roles: manager, receptionist, housekeeping, maintenance). Staff cannot
  self-register or use Google sign-in.
- **Admin** is a single fixed account seeded on first boot
  (`ADMIN_EMAIL` / `ADMIN_PASSWORD` in `server/.env`). It cannot be deleted.

Sessions: a 15-minute access token (httpOnly cookie) plus a rotating 7-day
refresh token. Disabling an account takes effect immediately.

## 2. Guests

### Booking
Browse room types on `/rooms`, open a room for details/photos, then book from
**My Bookings → New booking** (or the public booking form). Overlapping dates
for the same room are rejected with alternative suggestions — pick another room
or different dates.

### Digital key
When reception checks you in, you receive a **6-digit digital key** by email and
see a gold key badge on your booking. Present it at the front desk / smart lock.
The key is invalidated automatically at check-out.

### During your stay
- **Service requests** (extra towels, room service, …): Guest portal →
  Service Requests. Reception is notified in real time.
- **Profile**: update name/phone/country, stay preferences (bed, dietary,
  floor…), change your password, and upload a **profile photo**.
- **Privacy & Data**: download *Export my data* (JSON with your profile,
  bookings, invoices, feedback and requests) or *Delete my account*
  (anonymises your details — booking/invoice records are kept anonymised for
  tax compliance). Policy: `/privacy`.
- **Feedback**: rate cleanliness/staff/food/value after check-out.

### Billing
Invoices appear in the guest portal once issued; they are finalised at
check-out. Pay at reception or download the PDF invoice for your records.

## 3. Reception / Front desk

1. **Dashboard** — today's arrivals/departures, occupancy, alerts.
2. **Reservations** — search/filter bookings; create walk-in bookings;
   **Check in** (room → `occupied`, digital key issued + emailed);
   **Check out** (room → `cleaning`, housekeeping task auto-created, invoice
   finalised); cancel bookings (policy cut-off enforced).
3. **Billing** — review draft invoices, add service line items (room service,
   spa, laundry…), record payments, email or download the PDF to the guest.
   Overpayments are rejected.
4. **Housekeeping / Maintenance** — monitor task boards; reassign work to a
   specific housekeeper/technician from the **Assign** dropdown (manager/admin).

## 4. Housekeeping

- **My Tasks** shows tasks assigned to you (also notified in real time).
- **Start** a task when you begin cleaning; **Complete** it with optional
  *reported issues* — each issue automatically creates a maintenance request,
  and the room returns to `available` (unless a repair is needed).
- Urgent tasks (next guest arriving today/tomorrow) are flagged and prioritised.

## 5. Maintenance

- Incoming requests appear with numbers like `MNT-2026-0007`.
- **Assign** a technician (dropdown, manager/admin), **Start** work, then
  **Resolve** with resolution notes; resolution time is tracked automatically.
- Requests are auto-created from housekeeping reports and guest reports.

## 6. Admin / Manager

- **Dashboard & Reports** — revenue, occupancy, booking sources and forecasts
  are computed live from the database (60-second cache, refreshed on changes).
  Nightly jobs (00:00 overdue-invoice sweep, 02:00 demand forecast, 03:00
  backup) run automatically — check `GET /api/health` for job status.
- **Rooms** — manage room types (price, capacity, amenities) and photo
  galleries: upload a cover photo per room, and per room type add/remove
  gallery images with captions. Replacing a photo deletes the old file from
  Cloudinary automatically. Set room status (`available`, `occupied`,
  `cleaning`, `maintenance`, `reserved`) — an occupied room cannot jump
  straight to `available`; it goes through `cleaning`.
- **Staff** — create/disable staff accounts and upload staff photos.
- **Settings** — property info, taxes (room tax, service charge, city tax —
  snapshotted onto each new invoice), policies and notifications. Changing
  taxes never alters already-issued invoices.
- **Feedback** — read guest reviews (auto sentiment: positive/neutral/
  negative) and reply.
- **Audit Log** — every create/update/delete with actor and timestamp
  (secrets redacted) for accountability.
- **Service charges catalogue** — price list used for invoice line items.

## 7. Troubleshooting

| Symptom | Fix |
|---|---|
| “Email not verified” on login | Finish `/verify-email`; resend the code if expired |
| Photo upload fails (400/503) | Cloudinary must be configured with a valid `CLOUDINARY_CLOUD_NAME` (not `"Root"`), API key and secret in `server/.env` |
| Booking rejected as overlapping | Choose a suggested alternative room/date — the room is already booked for part of your range |
| Session expired | Refresh is automatic; if logged out, sign in again (15-min access token) |
| Invoice amounts look frozen | Taxes are snapshotted at invoice creation by design; new rates apply to new draft invoices only |

## 8. Privacy summary

Consent is captured at registration (required: data-processing; optional:
marketing). You can export or delete your data anytime from the guest portal
(**Profile → Privacy & Data**). Full policy: [`/privacy`](https://localhost:5173/privacy)
in the web app; API reference: [`API.md`](./API.md); schema: [`DATABASE.md`](./DATABASE.md).
