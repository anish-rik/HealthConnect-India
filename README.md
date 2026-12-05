# HealthConnect India

A personal project exploring what a secure, accessible health records platform could look like for India.

It started as a group project for the IDT Lab in my first semester — the initial prototype was built with the team (Neon Vector). After the semester ended I kept going, because healthcare is a space I genuinely want to build in. The codebase has since been substantially reworked: security holes patched, the architecture cleaned up, and the ABHA/ABDM integration taken further.

It is still a learning project. ABDM runs against a sandbox mock, it has no real users, and it is not production-ready. But the goal is to understand the problem deeply enough to eventually build something that is.

---

## What it does

- **Health records** — upload, store and browse a personal medical timeline (prescriptions, lab reports, visit summaries, discharge summaries, diagnostics) with file attachments
- **ABHA/ABDM integration** — verify and link an Ayushman Bharat Health Account, initiate consent requests, and fetch linked records (simulated against ABDM sandbox)
- **Three login methods** — phone + password, ABHA ID + password, SMS OTP
- **QR sharing** — generate a time-limited shareable link with an embedded QR code; anyone with the link can view the patient's timeline without logging in
- **Appointments** — book in-person, video, or phone consultations with time-slot selection
- **Accessibility first** — the interface targets elderly users: large touch targets, voice TTS on the landing page, 7-language support (EN, HI, KN, BN, TA, TE, ML), high-contrast themes

---

## Stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, Vite 7, TypeScript, Tailwind CSS v4, TanStack Router v1, TanStack Query v5, shadcn/ui |
| Backend | Node.js, Express 4, MongoDB (Mongoose 7), Multer, Helmet, Morgan, express-rate-limit |
| Auth | JWT (HS256), bcrypt — phone+password, ABHA ID, SMS OTP |
| Deploy | Vercel (frontend) · Render (backend) · MongoDB Atlas |

---

## Running locally

### Backend

```bash
cd backend
npm install
cp .env.example .env
# Set MONGODB_URI to your Atlas URI or a local MongoDB
# JWT_SECRET must be at least 32 characters
npm run dev        # nodemon, port 5001
```

Seed demo data (development only):

```bash
npm run seed               # creates demo accounts if they don't exist
npm run seed -- --reset    # drops and recreates demo data
```

Passwords are printed once to the terminal. Set `SEED_PASSWORD` in `.env` to use a fixed value instead.

### Frontend

```bash
cd frontend
npm install
cp .env.example .env.local
# Set VITE_API_URL=http://localhost:5001/api
npm run dev        # Vite, port 5173
```

---

## Environment variables

### Backend (`backend/.env`)

| Variable | Required | Description |
|---|---|---|
| `MONGODB_URI` | ✅ | MongoDB connection string |
| `JWT_SECRET` | ✅ | Minimum 32 characters |
| `FRONTEND_URL` | ✅ | Vercel URL for CORS (comma-separate multiple origins) |
| `NODE_ENV` | ✅ | `development` or `production` |
| `JWT_EXPIRY` | — | Token lifetime, default `1d` |
| `FAST2SMS_API_KEY` | — | Real SMS OTPs via Fast2SMS |
| `TWILIO_ACCOUNT_SID` | — | Fallback SMS via Twilio |
| `TWILIO_AUTH_TOKEN` | — | Twilio auth token |
| `TWILIO_PHONE_NUMBER` | — | Twilio sender number |
| `ABHA_CLIENT_ID` | — | ABDM sandbox credentials |
| `ABHA_CLIENT_SECRET` | — | ABDM sandbox credentials |
| `USE_MEMORY_DB` | — | `true` to allow in-memory DB fallback in development |
| `SEED_PASSWORD` | — | Fixed password for seeded demo accounts |

### Frontend (`frontend/.env.local`)

| Variable | Required | Description |
|---|---|---|
| `VITE_API_URL` | ✅ in prod | Backend API base URL |
| `VITE_DEMO_MODE` | — | `true` to enable offline demo mode (shows a banner) |

---

## API routes

All routes are prefixed `/api`.

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/auth/register` | — | Register |
| `POST` | `/auth/login` | — | Phone + password |
| `POST` | `/auth/login-abha` | — | ABHA ID + password |
| `POST` | `/auth/send-otp` | — | Send OTP to registered phone |
| `POST` | `/auth/verify-otp` | — | Verify OTP, receive JWT |
| `GET` | `/auth/profile` | JWT | Get profile |
| `PUT` | `/auth/profile` | JWT | Update profile |
| `GET` | `/records` | JWT | List records (paginated) |
| `POST` | `/records` | JWT | Create record (multipart for file attachments) |
| `GET` | `/records/:id` | JWT | Get record |
| `PUT` | `/records/:id` | JWT | Update record |
| `DELETE` | `/records/:id` | JWT | Delete record |
| `GET` | `/records/:id/attachments/:filename` | JWT | Download attachment |
| `POST` | `/records/:id/share` | JWT | Share record with another user (view only) |
| `GET` | `/appointments` | JWT | List appointments |
| `POST` | `/appointments` | JWT | Book appointment |
| `PUT` | `/appointments/:id` | JWT | Update appointment |
| `POST` | `/appointments/:id/cancel` | JWT | Cancel appointment |
| `POST` | `/abha/verify` | JWT | Verify ABHA number (simulated) |
| `POST` | `/abha/link` | JWT | Link ABHA to account (simulated) |
| `GET` | `/abha/status` | JWT | ABHA linkage and consent status |
| `POST` | `/share/generate` | JWT | Create time-limited QR share token |
| `GET` | `/share/my-tokens` | JWT | List active share tokens |
| `DELETE` | `/share/:tokenId` | JWT | Revoke share token |
| `GET` | `/share/public/:token` | — | Public patient timeline (no auth) |
| `GET` | `/health` | — | Health check (DB state, ABDM mode) |

---

## Scripts

```bash
# Backend
npm run dev        # nodemon
npm start          # production
npm test           # Jest
npm run lint       # ESLint
npm run seed       # seed demo data (development only)

# Frontend
npm run dev        # Vite dev server
npm run build      # production build
npm run typecheck  # tsc --noEmit
npm run lint       # ESLint
```

---

## Deployment

**Backend → Render:** configured via `render.yaml`. Set `MONGODB_URI`, `JWT_SECRET`, and `FRONTEND_URL` in the Render dashboard. See `docs/OWNER-ACTIONS.md` for the full checklist.

**Frontend → Vercel:** set `VITE_API_URL` to the Render backend URL in Vercel environment variables.

---

## What is simulated

- **ABDM/ABHA:** verification, linking, and consent flows use a local mock. No real ABDM API calls are made unless `ABHA_CLIENT_ID` and `ABHA_CLIENT_SECRET` are set.
- **SMS OTP:** without `FAST2SMS_API_KEY` or Twilio credentials, OTPs are printed to the server console in development and never sent to the client in production.

---

## Honest limitations

This is a learning project, not a product. A real deployment targeting Indian users would need cloud file storage (Render's free disk is ephemeral), httpOnly cookies instead of localStorage tokens, real ABDM OTP-based linking, and compliance with the DPDP Act 2023. Those are tracked in `docs/TODO-later.md`.
