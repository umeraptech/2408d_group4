# LuxuryStay HMS — API Reference

Base URL: `http://localhost:5000` (dev) · Interactive docs: `GET /api/docs` ·
OpenAPI spec: `server/swagger.json` (regenerate with `npm run swagger`).

## Conventions

- Auth: `Authorization: Bearer <accessToken>` **or** the `accessToken` httpOnly
  cookie. Access tokens live 15 minutes; `POST /api/auth/refresh` (refresh-token
  cookie, path-scoped) mints a new pair. Accounts are re-checked in the DB on
  every authenticated request, so disabling/deleting a user takes effect
  immediately.
- Roles: `admin`, `staff` (sub-roles `manager`, `receptionist`, `housekeeping`,
  `maintenance`), `guest`. Guest routes additionally require a verified email.
- Success envelope: `{ success, status, message, data }`.
  Error envelope: `{ success:false, status, message, errors?:[{field,message}], suggestions? }`.
- Validation failures are HTTP 400 with per-field errors. Lists are paginated
  (`page`, `limit` ≤ 100) unless noted.
- Rate limits: global 300/15min per IP (health exempt), auth 5/15min per
  IP+email, password-reset/email-code 3/15min per IP+email (all skipped in tests).

## Auth — `/api/auth`

| Method | Path | Access | Notes |
|---|---|---|---|
| POST | `/register` | public | Guest self-registration; 6-digit Gmail code sent. Requires `dataProcessingConsent: true`; optional `marketingConsent` (GDPR, recorded with `consentGivenAt` + `consentVersion: "1.0"`) |
| POST | `/verify-email` | public | `{email, code}` |
| POST | `/resend-verify` | public | `{email}` |
| POST | `/login` | public | Sets `accessToken` + `refreshToken` cookies |
| GET | `/google` | public | Google OAuth start (Gmail only; 503 if unconfigured) |
| GET | `/google/callback` | public | Redirects to client `/auth/callback?token=…` |
| POST | `/refresh` | cookie | Rotate access token |
| POST | `/logout` | any | Revokes refresh token, clears cookies |
| GET | `/me` | any authenticated | Current profile |
| POST | `/forgot-password` | public | `{email}` — reset token emailed |
| POST | `/reset-password` | public | `{email, token, newPassword}` |
| POST | `/change-password` | authenticated | `{currentPassword, newPassword}` |

Password policy: minimum 8 characters with upper/lowercase, a number and a symbol.

## Users — `/api/users` (authenticated)

| Method | Path | Access |
|---|---|---|
| GET | `/` | admin |
| POST | `/staff` | admin (password-only accounts, auto-verified) |
| GET | `/:id` | self or admin |
| PATCH | `/:id` | self or admin |
| DELETE | `/:id` | admin (fixed admin account protected) |
| PATCH | `/:id/status` | admin |
| PATCH | `/:id/duty` | self/admin |
| PATCH | `/me/avatar` | self (multipart `image` → Cloudinary) |
| PATCH | `/:id/avatar` | admin (multipart `image`) |
| GET | `/me/export` | self — GDPR portability: profile, reservations, invoices, feedback, service requests (secrets stripped) |
| DELETE | `/me` | self — GDPR erasure: anonymises PII (`Deleted User`, `deleted+<id>@anon.example`), deactivates, revokes refresh tokens, bumps `tokenVersion`; admin self-delete → 403 |

> Route-order note: `/me/*` routes are registered **before** `/:id` in `userRoutes.js`.

## Rooms — `/api/rooms`

| Method | Path | Access |
|---|---|---|
| GET | `/` | public — room types with availability counts |
| GET | `/availability?checkIn&checkOut&guests` | public |
| GET | `/inventory`, `/status-summary` | admin/staff |
| POST | `/types` | admin (multipart `image` → Cloudinary; 503 if unconfigured) |
| PATCH | `/types/:id` | admin (multipart `image` supported) |
| POST | `/types/:id/images` | admin — add gallery photo (multipart `image`, optional `caption`) |
| DELETE | `/types/:id/images/:imageId` | admin — remove gallery photo + Cloudinary asset |
| POST | `/` | admin (multipart `image` supported) |
| GET | `/:id` | public |
| PATCH | `/:id/status` | admin/staff (occupied→available coerces to `cleaning`) |
| PATCH | `/:id` | admin/manager (multipart `image` supported; replacing a photo deletes the old Cloudinary asset) |
| DELETE | `/:id` | admin |

Room statuses: `available | occupied | cleaning | maintenance | reserved`.

## Reservations — `/api/reservations`

| Method | Path | Access |
|---|---|---|
| GET | `/` | admin/staff (filters: status, guest, room, source, from, to) |
| GET | `/mine` | guest (own bookings only) |
| GET | `/today`, `/stats` | admin/staff · admin |
| POST | `/` | guest/public — overlap → 409 + `suggestions` |
| GET | `/:id` | authenticated |
| PATCH | `/:id` | authenticated |
| PATCH | `/:id/check-in`, `/:id/check-out` | admin/manager/receptionist |
| POST | `/:id/cancel` | authenticated |

Check-in generates a **6-digit digital key** (`Reservation.keyCode` + `keyIssuedAt`),
returned in the check-in response and included in the guest confirmation email.
Check-out clears `keyCode`. Check-out side effects: room → `cleaning`, automatic housekeeping task
(urgent when the next arrival for that room is today/tomorrow), draft invoice
finalised, emails + socket events emitted.

## Invoices & Services — `/api/invoices`, `/api/services`

| Method | Path | Access |
|---|---|---|
| GET | `/invoices`, `/invoices/stats` | admin/staff · admin |
| POST | `/invoices` | admin/staff |
| GET | `/invoices/:id` | authenticated |
| POST/PATCH/DELETE | `/invoices/:id/line-item[/:itemId]` | admin/staff (draft only) |
| POST | `/invoices/:id/payment` | admin/staff (overpayment rejected) |
| POST | `/invoices/:id/email` | authenticated |
| GET | `/invoices/:id/pdf` | authenticated (locally generated PDF fallback) |
| PATCH | `/invoices/:id/cancel` | admin (paid invoices blocked) |
| GET/POST/PATCH/DELETE | `/services[/:id]` | read admin/staff · writes admin |

## Operations

| Resource | Base | Highlights |
|---|---|---|
| Housekeeping | `/api/housekeeping` | stats, team-workload, my-tasks; complete with `reportedIssues[]` auto-creates maintenance requests and frees `cleaning` rooms |
| Maintenance | `/api/maintenance` | numbers `MNT-<year>-<seq>`; stats, assign/start/resolve |
| Reports | `/api/reports` | `/dashboard` admin+staff; all others admin. 60s cache, DB-computed |
| Feedback | `/api/feedback` | public list; guest submit; staff stats + reply |
| Service requests | `/api/service-requests` | guest create + `/mine`; staff status/assign |
| Settings | `/api/settings` | admin; nested property/taxes/policies/integrations/notifications; secrets masked |
| Notifications | `/api/notifications` | own list, unread-count, read/read-all |
| Audit logs | `/api/audit-logs` | admin; mutations only, secrets redacted |
| Health | `/api/health`, `/api/health/ready` | liveness + DB readiness. `/api/health` also reports `cronJobs`: `backup: daily 03:00`, `forecast: daily 02:00`, `overdueInvoices: daily 00:00` |

## Real-time (Socket.IO)

Rooms: `user:<id>`, `role:<role>`, `role:<staffRole>`, `housekeeping`,
`staff`, `maintenance`. Events: `room:statusChanged`, `reservation:*`,
`housekeeping:taskAssigned|taskCompleted|taskUpdated`,
`maintenance:requestCreated|requestResolved`, `notification:new`,
`dashboard:update`.
