# Menler LMS

Standalone LMS for Menler — its own backend + frontend, sharing the marketing site's
MongoDB Atlas cluster (uses only `lms_*` collections, so it never touches leads/orders).

```
menler-lms/
├── server/   Express + Mongoose API  → /api/lms   (port 4100)
└── client/   React + Vite frontend    → lms.menler.in (port 5174)
```

## Run locally

### 1. Backend
```bash
cd server
npm install
cp .env.example .env        # then edit .env
#   MONGODB_URI  = the SAME connection string as the marketing backend
#   JWT_SECRET   = any long random string
#   LMS_SEED_PASSWORD = a strong password of your own for the first admin
npm run seed                # creates admin@menler.in with LMS_SEED_PASSWORD + sample programs
npm run dev                 # http://localhost:4100
```

### 2. Frontend
```bash
cd client
npm install
cp .env.example .env        # VITE_API_URL=http://localhost:4100/api/lms
npm run dev                 # http://localhost:5174
```

Open http://localhost:5174 and log in with the seeded admin.

## Roles
`student` · `mentor` · `admin` — a user has one. Signup is student-only;
mentors/admins are provisioned by an admin. Access is role-gated end to end:
the API rejects unknown/retired roles at login and on every request
(`requireAuth` + `requireRole`), and the client only mounts each role's own routes.

## API (Phase 1)
- `POST /api/lms/auth/register | login | refresh | forgot | reset`
- `GET | PATCH /api/lms/me`
- `GET /api/lms/programs` · `GET /api/lms/programs/:id` · `POST|PATCH` (admin only)

## Deploy
- **Backend** → Render, from [render.yaml](render.yaml) (Blueprint: root `server/`, start
  `npm start`, health check `/health`, **region Singapore**). It prompts for the secrets;
  `LMS_APP_URL=https://lms.menler.in,https://menler-lms.vercel.app` (comma-separated;
  it is what feeds the CORS allowlist). Never set `PORT` — Render injects it.
- **Frontend** → Vercel (root `client/`). Env: `VITE_API_URL=https://<render-lms>/api/lms`
  — the `/api/lms` suffix is required, and Vite bakes it in at build time, so changing it
  needs a redeploy. Point `lms.menler.in` at it.
- The region is load-bearing: students and the Atlas cluster are both in India, and Render
  cannot move a service after creation. See
  [docs/RENDER-SINGAPORE-MIGRATION.md](docs/RENDER-SINGAPORE-MIGRATION.md).
- Optional backend env, per feature: `RESEND_API_KEY`/`MAIL_FROM` (account emails),
  `VDOCIPHER_API_SECRET` (lesson video), `OPENROUTER_API_KEY` (AI grading),
  `GOOGLE_DRIVE_API_KEY` (submission checks).
- Allow Render's outbound IPs in MongoDB Atlas (or `0.0.0.0/0`), or the backend cannot
  reach the database.

## Data isolation rule
This service must only ever read/write `lms_*` collections. Never touch the marketing
collections (`leads`, `orders`, `users`) — that keeps the shared database safe.
