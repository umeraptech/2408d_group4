# LuxuryStay Client

React + Vite frontend for the LuxuryStay Hospitality HMS. The static HTML
template at the repository root was converted page-by-page into React routes,
keeping the template CSS (`src/styles/`, Option A) and serving images/video
from `public/img` and `public/video`.

## Run

```bash
# terminal 1 — API (proxied by Vite)
cd ../server && npm run dev        # http://localhost:5000

# terminal 2 — client
npm install
npm run dev                        # http://localhost:5173
```

The Vite dev server proxies `/api` and `/socket.io` to `http://localhost:5000`
(see `vite.config.js`), so no CORS configuration is needed in development.

## Flows

- Public: `/`, `/rooms`, `/rooms/:id`, `/about`, `/restaurant`, `/news`, `/contact`
- Auth: `/login`, `/register`, `/verify-email`, `/forgot-password`, `/auth/callback` (Google)
- Staff: `/dashboard` (live KPIs from `GET /api/reports/dashboard`, socket-refreshed),
  reservations, rooms, guests, staff, billing, housekeeping, maintenance, reports, feedback, settings
- Guest portal: `/guest`, `/guest/bookings`, `/guest/profile`, `/guest/feedback`

First working flow: open `/login`, sign in with the seeded admin
(`admin@luxurystay.com` / `ADMIN_PASSWORD` from `server/.env`) and you land on
the staff dashboard; guests land on `/guest`.

## Notes

- All dashboard/report numbers come from MongoDB aggregations via
  `/api/reports/*` — nothing is hardcoded in the frontend.
- Room-type photos upload via `POST /api/rooms/types` (multipart) to Cloudinary
  when configured; without an image the template photos are used as fallbacks.
- `npm run build` produces the production bundle in `dist/`.
