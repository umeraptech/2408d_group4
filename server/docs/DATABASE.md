# LuxuryStay HMS — Database Design

MongoDB via Mongoose. All collections live in the database named in
`MONGO_URI` (`luxurystay` locally / in compose). Tests use `MONGO_URI_TEST`
when set, otherwise the same cluster with a `_test` suffix convention.

## Collections

| Collection | Purpose | Key fields / notes |
|---|---|---|
| `users` | All accounts | `role: admin\|staff\|guest`, `staffRole` (staff only), bcrypt `password` (`select:false`, 12 rounds), `googleId` (sparse unique), `isEmailVerified`, `emailVerifyCode`/`resetPasswordToken` stored **hashed**, `status: active\|inactive\|suspended`, `tokenVersion`, `membershipTier`, `rewardPoints`, `avatar {url,publicId,caption}`, `phone`, `country`, `preferences {preferredRoomType,bedPreference,dietary,floorPreference,specialRequests}`, `consent {marketing (default false), dataProcessing (default true), consentGivenAt, consentVersion "1.0"}` (GDPR). Email unique. Sensitive fields stripped in `toJSON`. The seeded admin (`ADMIN_EMAIL`) is fixed: cannot be deleted or have its role changed. Self-deletion (`DELETE /api/users/me`) anonymises PII instead of removing the document so financial records stay linkable. |
| `refreshtokens` | Refresh sessions | `tokenHash` (SHA-256 of the JWT), `expiresAt`, `userAgent`, `ip` |
| `roomtypes` | Room categories | `name` unique, `basePrice`, `capacity`, `bedConfiguration`, `size`, `amenities[]`, `images[{url,publicId,caption}]`, `isActive`. Virtual `primaryImage` = first gallery image (exposed in JSON/object output). |
| `rooms` | Physical rooms | `roomNumber` unique, `roomType` ref, `floor`, `status` enum, `image {url,publicId,caption}`, `lastCleanedAt`, `lastMaintenanceAt`. Indexes: `{floor}`, `{status, roomType}`. Pre-save: occupied→available coerces to `cleaning`; entering maintenance stamps `lastMaintenanceAt`. Post-save emits `room:statusChanged`. |
| `reservations` | Bookings | `bookingId` `LS-<year>-<seq:4>` from Counter, `guest`, `room`, `roomType` refs, `checkIn/checkOut`, `nights` (computed), `priceAtBooking`, `status`, `source`, `keyCode` (6-digit digital key, set at check-in, cleared at check-out) + `keyIssuedAt`. Indexes on dates/status/guest. |
| `invoices` | Billing | `invoiceNumber` `INV-<year>-<seq:4>`, `reservation`, `guest`, `lineItems[]` (description/category/quantity/unitPrice/total), `payments[]` (amount/method/transactionId/paidAt), snapshotted `taxRate`, `serviceChargeRate`, `cityTaxAmount`, computed `subtotal/taxAmount/serviceChargeAmount/total/amountPaid`, `status: draft\|issued\|partial\|paid\|overdue\|cancelled`. Pre-validate recomputes all money fields. |
| `servicecharges` | Chargeable extras | Seeded defaults: Room Service $25, Breakfast $18, Spa $120, Laundry $15, Minibar $30, Airport Transfer $65, Extra Bed $20, Late Check-out $40 |
| `settings` | Property singleton | Nested `property/taxes/policies/integrations/notifications`. Pre-validate rejects a second document. Defaults: room tax 12%, service 5%, city tax $3/night, cancellation cutoff 48h, check-in 14:00, check-out 12:00, currency USD. `Settings` model is a flat-shape shim over this singleton (`getSettings()`). |
| `housekeepingtasks` | Cleaning work | `taskType: checkout_clean\|service_clean\|turndown\|deep_clean`, `room`, `assignedTo`, `createdBy`, `priority`, `status`, `reportedIssues[]`, `startedAt/completedAt/durationMinutes`. Indexes `{room,status}`, `{assignedTo,status}`, `{status,createdAt}`. |
| `maintenancerequests` | Repairs | `requestNumber` `MNT-<year>-<seq:4>` (Counter), `room`/`area`, `category`, `priority`, `status`, `reportedBy`, `assignedTo`, `resolutionTimeMinutes` |
| `servicerequests` | Guest in-stay requests | guest, category, status, assignee |
| `feedback` | Stay reviews | Nested `ratings.{overall,cleanliness,staff,food,value,location}` (1–5), computed `sentiment` (≥4 positive, 3 neutral, ≤2 negative), `staffReply.text` |
| `notifications` | In-app alerts | target user/role, type/title/message/link, read flag |
| `auditlogs` | Mutation trail | actor, action, entity/entityId derived from path, sanitized before/after (password/token/secret/code redacted), ip, userAgent |
| `counters` | Atomic sequences | `_id` = sequence key (`reservation`, `invoice`, `maintenance`, …), `seq` via `$inc` upsert |
| `forecasts` | Demand forecast | `date` unique, `predictedBookings`, `predictedOccupancy` (refreshed nightly by cron) |

## Money & tax rules

- Tax rates are **snapshotted into each invoice at creation** from `Setting`.
  Draft invoices re-sync their rates while still `draft`; issued/paid
  historical invoices never change when settings change.
- Invoice math: `subtotal = Σ lineItems`; `taxAmount = subtotal × taxRate%`;
  `serviceChargeAmount = subtotal × serviceChargeRate%`;
  `total = subtotal + taxes + service + cityTaxAmount − discount`.
- Overpayment is rejected; payments on cancelled/paid invoices are rejected.

## Lifecycle automation

- Reservation create → draft invoice auto-created; check-in → room `occupied`;
  check-out → room `cleaning` + housekeeping task (+ urgent role notification
  when the next arrival for that room is today/tomorrow) + invoice finalised.
- Housekeeping complete → one maintenance request per `reportedIssues` entry;
  a `cleaning` room flips to `available`.
- Nightly crons: overdue-invoice sweep (00:00), forecast regeneration (02:00),
  `mongodump` backup keeping the newest 7 archives (03:00).

## Seeding

- First boot auto-seeds the fixed admin, demo staff/guest users, default
  service charges and the settings singleton (`seedAdmin.js`).
- `npm run seed:demo` additionally seeds Demo Deluxe rooms 9001–9006, a
  checked-in demo reservation and a paid invoice (idempotent — see DEMO.md).

## Entity-relationship diagram

```mermaid
erDiagram
    User ||--o{ Reservation : "guest books"
    User ||--o{ Invoice : "billed"
    User ||--o{ RefreshToken : "sessions"
    User ||--o{ Notification : "receives"
    User ||--o{ Feedback : "writes"
    User ||--o{ ServiceRequest : "raises"
    User ||--o{ HousekeepingTask : "assigned / created"
    User ||--o{ MaintenanceRequest : "assigned / reported"
    User ||--o{ AuditLog : "actor"
    RoomType ||--o{ Room : "categorises"
    RoomType ||--o{ Reservation : "booked type"
    Room ||--o{ Reservation : "reserved"
    Room ||--o{ HousekeepingTask : "cleaned"
    Room ||--o{ MaintenanceRequest : "repaired"
    Reservation ||--|| Invoice : "draft auto-synced, finalised at check-out"
    Invoice ||--o{ Payment : "payments[] embedded"
    Counter ||--o{ Reservation : "LS-<year>-<seq>"
    Counter ||--o{ Invoice : "INV-<year>-<seq>"
    Counter ||--o{ MaintenanceRequest : "MNT-<year>-<seq>"
    Setting ||--o{ Invoice : "tax rates snapshotted at creation"
    Forecast {
        date date UK
        float predictedOccupancy
        int predictedBookings
    }
```
