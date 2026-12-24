# BusGo — Complete Intercity Bus Booking Application

BusGo is a full-stack bus booking platform built with **React**, **Node.js / Express**, **WebSockets**, and **MongoDB** (native `mongodb` Node.js driver).

## Key Features

- **Independent Search**: From/To autocomplete, swap cities, date picker, passenger selector, AC/Non-AC & Sleeper/Seater filters, sorting.
- **Bus Picks & Offers**: Curated recommendations with distinct fleet photography and 10 server-validated festival/travel coupons (`FESTIVE20`, `DIWALI25`, `SANKRANTI15`, `FIRSTGO25`, etc.).
- **Real-Time Seat Selection & 5-Minute Atomic Locking**:
  - WebSocket live seat updates (`/ws`) across concurrent viewers.
  - Atomic server-side reservation locks using per-schedule mutex serialization, conditional MongoDB updates, and unique compound index `{ scheduleId: 1, seatNumber: 1 }` on `seatReservations` with TTL expiration.
  - Guarantees that when 5 users attempt to book the same seat simultaneously, **only the first user succeeds** and the other 4 receive an immediate conflict response.
  - Authoritative 5-minute countdown survives page refreshes via URL query persistence and server timestamp sync.
  - Background expiration sweeper automatically releases expired seats and notifies affected users.
- **Three Authentication Methods**:
  - Email & Password (bcrypt hashing, JWT Bearer + HttpOnly cookies, forgot/reset password flow).
  - Continue with Google (real ID token verification when `GOOGLE_CLIENT_ID` is configured; clearly labeled Demo Google Sign-In fallback otherwise).
  - Mobile Number & OTP (server-generated OTP, expiry, rate limiting, resend cooldown; clearly labeled Demo OTP mode when SMS credentials are not configured).
- **Payments**:
  - Demo Payment mode (`Success`, `Pending`, `Failure`) clearly marked *"Demo Payment – No Real Money Deducted."*
  - Optional Razorpay integration with server order creation and HMAC-SHA256 signature verification (`crypto.timingSafeEqual`).
- **Digital QR Tickets & PDF Download**: Server-generated QR codes (`qrcode`) and downloadable PDFs (`jspdf`), with clear Demo Ticket labeling.
- **Live Bus Tracking**: Interactive route corridor map with simulated GPS telemetry clearly labeled *"Simulated GPS Data — Demo Mode"*.
- **Light & Dark Themes**: Tailwind v4 dual-theme persisted across refreshes.
- **Six Languages**: English, Telugu, Hindi, Tamil, Kannada, and Malayalam across navigation, search, booking, checkout, user dashboard, and admin dashboard.
- **Separate Admin Console**: One-time first-run admin setup claim (locks automatically once claimed or when `ADMIN_BOOTSTRAP_PASSCODE` is configured) with CRUD for buses, routes, schedules, bookings, active seat locks, offers/coupons, and users.

## Environment Variables

Copy `.env.example` to `.env` and fill in your credentials:

- `MONGODB_URI` — MongoDB Atlas connection string. When unset in local preview, BusGo automatically uses a local atomic Mongo-compatible store persisted to `.data/busgo-mongo.json` with unique index enforcement and mutex serialization.
- `MONGODB_DB_NAME` — Database name (default: `busgo`).
- `APP_URL` / `CORS_ORIGINS` — Deployed frontend origins for CORS allowlist.
- `ADMIN_BOOTSTRAP_PASSCODE` — Optional environment passcode for admin login (always overrides claimed fallback hash).
- `GOOGLE_CLIENT_ID` / `VITE_GOOGLE_CLIENT_ID` — Optional Google OAuth client ID.
- `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` — Optional Razorpay credentials (server-only secret).
- `SMS_PROVIDER_API_KEY` — Optional SMS gateway API key for Mobile OTP delivery.

## Running Locally

```bash
npm install
npm run dev
```

## Production Deployment (Vercel + Render + MongoDB Atlas)

1. **MongoDB Atlas**: Create a cluster and copy the connection URI into `MONGODB_URI`.
2. **Backend (Render)**: Deploy the Node.js server (`npm run build && npm start`) with `MONGODB_URI`, `APP_URL`, `CORS_ORIGINS`, and optional payment/OAuth/SMS env vars.
3. **Frontend (Vercel)**: Build the Vite frontend (`npm run build`) outputting `dist/`.
