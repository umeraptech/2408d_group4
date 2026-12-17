# LuxuryStay HMS — Demo Guide

## Quick start

```powershell
# terminal 1 — API (http://localhost:5000, docs at /api/docs)
cd server; npm install; copy .env.example .env   # fill in your values
npm run dev

# terminal 2 — web app (http://localhost:5173, API/socket proxied to :5000)
cd client; npm install; npm run dev
```

First boot auto-seeds the fixed admin plus demo staff/guest accounts.
Run `npm run seed:demo` in `server/` to add sample rooms/booking/invoice data
(idempotent — safe to re-run).

## Demo accounts

| Role | Email | Password |
|---|---|---|
| Admin (fixed) | `admin@luxurystay.com` (`ADMIN_EMAIL`) | `ADMIN_PASSWORD` from `server/.env` |
| Manager | `demo.manager@luxurystay.com` | `Manager!2025` |
| Receptionist | `demo.receptionist@luxurystay.com` | `Reception!2025` |
| Housekeeping | `demo.housekeeping@luxurystay.com` | `Housekeep!2025` |
| Guest (verified, gold) | `demo.guest@luxurystay.com` | `GuestDemo!2025` |
| Guest (unverified) | `demo.guest2@luxurystay.com` | `GuestDemo!2025` |

Demo passwords exist only for local evaluation — change or remove them
(`seedDemoUsers` in `server/src/seeds/seedAdmin.js`) before any real deployment.

## Sample data (`npm run seed:demo`)

- Room type **Demo Deluxe** — $420/night, capacity 2, king bed, 45 m².
- Rooms **9001–9006** (floor 9): 9001–9003 `occupied`, 9004 `cleaning`,
  9005 `maintenance`, 9006 `available`.
- A **checked-in** reservation for the demo guest in room 9001 starting today
  (3 nights) and its matching **paid** invoice.

This makes the dashboard come alive immediately after login: revenue,
occupancy (3/6 rooms occupied), room-status donut/bar charts, today's
activity feed and the 7-day revenue series all show real numbers.

## Suggested walkthrough

1. Sign in as admin → `/dashboard` — confirm the KPIs above.
2. Receptionist: create a reservation for room 9006 → check in → check out.
   Watch the room flip to `cleaning` and a housekeeping task appear.
3. Housekeeping: open **My Tasks**, start + complete with a reported issue —
   a `MNT-<year>-<####>` maintenance request is created automatically.
4. Billing: open the invoice, record a payment, download the PDF, email it.
5. Guest: sign in as `demo.guest@…`, open **My Bookings**, raise a service
   request and a maintenance report; submit feedback after check-out.
6. Reports (admin): monthly revenue, revenue by room type, booking sources,
   guest demographics, occupancy trend.

## Timed demo script (0:00 – 5:00)

| Time | Screen / action | What to point out |
|---|---|---|
| 0:00 | Public home `/` (hero, News & Events) → `/rooms` | Template-staged site, room-type cards with `primaryImage`, live availability |
| 0:30 | Register as a new guest (tick data-processing consent) → verify email → login | GDPR consent captured (`consentGivenAt`, v1.0); 6-digit Gmail verification (dev: code is logged) |
| 1:00 | Guest portal → **My Bookings** → create booking for room 9006 | Overlap-safe booking; draft invoice auto-created behind the scenes |
| 1:30 | Receptionist → **Reservations** → check in | **Digital key**: 6-digit `keyCode` shown as a gold badge + emailed to the guest |
| 2:00 | Admin → **Dashboard** + **Reports** | KPIs from live Mongo aggregations (60s cache), revenue/occupancy charts |
| 2:30 | Admin → **Rooms** | Upload/replace room photo (`image`), open “Room types & photos”, add gallery image with caption |
| 3:00 | Receptionist → check out reservation | Room → `cleaning`, invoice finalised; urgent housekeeping task if next arrival is today/tomorrow |
| 3:30 | Housekeeping → complete task with a reported issue | Room flips `available`; a `MNT-<year>-<####>` maintenance request is auto-created |
| 4:00 | Manager → **Housekeeping / Maintenance** | Reassign task from dropdown; realtime socket updates for the assignee |
| 4:20 | Billing → record payment, download PDF, email invoice | Draft→issued→paid lifecycle, tax rates snapshotted at creation |
| 4:40 | Guest → **Profile → Privacy & Data** | Export my data (JSON download); marketing-consent status; see `/privacy` policy page |
| 5:00 | Admin → **Staff** | Upload a staff avatar photo; audit log shows every mutation from the demo |

## Known credential limits (local dev)

`server/.env` ships with placeholder Gmail/Google/Cloudinary credentials, so:

- **Email**: falls back to a JSON dev transport — verification/reset codes are
  logged instead of delivered. Set a real Gmail + App Password to send mail.
- **Google login**: disabled with a clear 503 until real OAuth client
  credentials are configured (Gmail addresses only).
- **Image uploads / invoice PDF hosting**: 503 with a clear message when
  Cloudinary is unconfigured; invoice PDFs are still generated and served
  locally via `GET /api/invoices/:id/pdf`.

Everything else (auth, rooms, reservations, billing, housekeeping,
maintenance, reports, feedback, realtime sockets) works fully offline
against MongoDB.
