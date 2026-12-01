# TaskFlow AI: Deployment Guide

The deployment configuration is ready, but nothing has been deployed. No services or databases were created. Secrets never go in Git: set them in the hosting provider's dashboard.

## Architecture

| Part | Technology | Hosting |
| --- | --- | --- |
| Backend API | Node.js 20+ · Express 5 · TypeScript · Prisma 7.10.1 (`@prisma/adapter-pg`) | Render Web Service or any Node host |
| Database | PostgreSQL (Neon, per BE-001) | Managed PostgreSQL |
| Frontend | React 19 · Vite 6 · Tailwind 4 | Any static host with SPA fallback |

All API routes use the `/api` prefix: `/api/auth`, `/api/users`, `/api/tasks`, `/api/planner`. The health check is `GET /health`.

## Backend (`backend/`)

| Step | Command |
| --- | --- |
| Install | `npm ci` |
| Generate Prisma Client | `npx prisma generate` (needs `DATABASE_URL` set; it does not connect to the database) |
| Build | `npm run build` |
| Apply migrations | `npx prisma migrate deploy` (run once per release, before starting) |
| Start | `npm start` (runs `node dist/server.js`) |

On Render, use these two commands:
- **Build Command:** `npm ci && npx prisma generate && npm run build`
- **Start Command:** `npx prisma migrate deploy && npm start`

| Variable | Required | Example / notes |
| --- | --- | --- |
| `DATABASE_URL` | yes | `postgresql://USER:PASSWORD@HOST/DB?sslmode=require`. Secret. |
| `JWT_SECRET` | yes | Random string of 32 characters or more. Secret. It also signs planner proposals, through a derived key. |
| `NODE_ENV` | yes | `production` (hides internal error details) |
| `CORS_ORIGINS` | yes | The frontend origin(s), comma-separated, e.g. `https://taskflow.example.com` |
| `PORT` | no | Provided by the host (default 3000) |

For local development, copy `.env.example` to `.env`. The server loads it automatically.

**Migrations:** only `prisma migrate deploy` is used. It applies committed migrations and never resets data. Do not run `migrate reset` or `migrate dev` against a shared or production database.

**⚠ Existing databases created from `feature/database` (BLOCKED, needs approval from Baya and the PM).**

The committed history is `20261201000000_init_user` followed by `20261201150000_adopt_database_foundation` (Hanan's unification, PR #7). This replaces Baya's original single migration, `20261201103913_init_database`.

- **New, empty databases:** `migrate deploy` works. This was verified on an isolated PostgreSQL 19 database.
- **A database that already applied `init_database`** (for example, Baya's Neon development branch): `migrate deploy` would try to create "User" again and fail.
- **Evidence:** both histories produce an **identical final schema**. This was checked by applying each history to a separate empty database and comparing `pg_dump --schema-only` output.
- **Proposed fix (metadata only, no SQL is executed):** after a backup, and only with approval, run
  `npx prisma migrate resolve --applied 20261201000000_init_user`
  `npx prisma migrate resolve --applied 20261201150000_adopt_database_foundation`
  then check the result with `npx prisma migrate status`.

  This has **not** been run against any shared database.

**AI provider:** none is approved. The planner uses the deterministic advisor, which is labelled `aiGenerated: false`, so no AI variables are needed. A future approved provider would plug into `src/modules/planner/advisor.ts` (`PlanAdvisorProvider`). Its API key would be a server-side environment variable only.

## Frontend (`frontend/`)

| Step | Command |
| --- | --- |
| Install | `npm ci` |
| Build | `npm run build` (output in `dist/`) |

| Variable | Required | Notes |
| --- | --- | --- |
| `VITE_API_BASE_URL` | yes | The backend origin without `/api`, e.g. `https://taskflow-api.onrender.com`. Not a secret. It is set at build time. |

**SPA fallback:** every unknown path must serve `index.html`.
- **Netlify / Cloudflare Pages:** `frontend/public/_redirects` is included (`/* /index.html 200`).
- **Render Static Site:** add a rewrite rule from `/*` to `/index.html`.
- **Other hosts:** configure the equivalent rewrite.

Demo Mode works only in development (`import.meta.env.DEV`), so production builds always use the real API.

## Verification after deploy

1. `GET https://<api>/health` returns `{"status":"ok"}`.
2. Register, log in, create a task, preview a plan, accept it, then open My Schedule.
3. Check that the browser console shows no CORS errors. If it does, `CORS_ORIGINS` must exactly match the frontend origin.

## Tests

| Command | Scope |
| --- | --- |
| `cd backend && npm test` | Unit, mock-based and HTTP tests. The real-database suite is skipped. |
| `cd backend && TEST_DATABASE_URL=postgresql://user@localhost:5432/taskflow_it npm run test:db` | Real PostgreSQL integration. Use an isolated **local** database whose name ends in `_test` or `_it`, with migrations applied. The suite refuses any other database and deletes only the rows it created. |
| `cd frontend && npm test` | Frontend unit tests, including the API mappers. |
