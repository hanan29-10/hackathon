# TaskFlow AI frontend

FE-001 � Joud & Jana � `feature/frontend`

## Run

Requires Node.js 22.6+ (Node 24 used for verification).

```powershell
cd frontend
npm install
Copy-Item .env.example .env.local
npm run dev
```

Set `VITE_API_BASE_URL` to the public backend origin, without `/api`. This is not a secret. Authentication uses the returned access token in `Authorization: Bearer`; sessionStorage retains the token only for the browser tab. Logout and HTTP 401 clear it. No credentials are stored. Backend authorization remains mandatory.

To explore without a backend, run `npm run dev`, open `/login`, and click **Try Demo**. No flag, credentials, or backend is needed. Ordinary login and registration always use the real backend. The development-only button starts a mock session retained across reloads in the current tab. Logging out ends that session. Demo task changes and accepted plans are in memory and reset on reload. Workspace and AI labels identify the demo. Production builds hide the button, ignore saved demo markers, and use the real API. The previous `VITE_DEMO_MODE` flag is no longer used.

```powershell
npm run typecheck
npm run build
node --test tests/demo.test.mjs
```

Deploy `dist/` with SPA fallback to `index.html`. No deployment or GitHub push was requested or performed.

## Routes

- Login `/login` and register `/register`: validation, visibility toggle, pending/error states.
- Dashboard `/dashboard`: task-derived totals, progress, focus, upcoming deadlines, planner entry.
- My Tasks `/tasks`: search, priority/status filters, CRUD, completion, expandable subtasks.
- Task Details `/tasks/:id`: metadata, subtask actions, progress and remaining effort.
- AI Planner `/ai-planner`: capacity, preview, explanations, deadline risk, excluded work, accept/keep actions.
- My Schedule `/schedule`: accepted current plan grouped by local date, working time and capacity.

Subtask completion does not change parent status. Workload excludes parents that have subtasks to avoid double counting. Dashboard metrics count main tasks; due soon means within 72 hours. Dates display in the browser's timezone.

## Integrated API contract (final integration)

The real backend contract is now integrated: see `../DEPLOYMENT.md` and `backend/src/modules/planner/README.md`. The adaptation lives only in `src/shared/api/client.ts` and the feature `api.ts` / `mappers.ts` files:
- Errors are read from the backend's `{ error: { message } }` envelope.
- `register` signs in after creating the account.
- `/me` unwraps `{ user }`.
- The task list flattens nested subtasks.
- PATCH never sends `parentTaskId`.
- The planner sends the browser time zone, saves the chosen availability (`/api/users/me/availability`), and accepts with the signed proposal ID.

The provisional table below is kept for history.

## Provisional API contract � confirm with backend team

The workspace had no `docs/API_CONTRACT.md`, backend, Prisma files, remote, or prior repository. No mismatches could be assessed. Types and payload assumptions are isolated in `src/shared/api/` and feature `api.ts`/`types.ts` files; confirm these with Hanan, Shaima, and Sara before claiming integration passes.

All response bodies are assumed to be direct JSON objects/arrays, with no envelope. Errors may contain `{message: string}`. Task enums and fields follow the supplied task. Deletion accepts any successful status, including 204.

| Method | Path | Request | Response |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | `{name,email,password}` | `{accessToken,user}` |
| POST | `/api/auth/login` | `{email,password}` | `{accessToken,user}` |
| GET | `/api/auth/me` | � | `User` |
| GET | `/api/tasks` | � | `Task[]`, including subtasks |
| POST | `/api/tasks` | `TaskInput`, including nullable parentTaskId | `Task` |
| GET | `/api/tasks/:id` | � | `Task` |
| PATCH | `/api/tasks/:id` | Partial TaskInput | `Task` |
| DELETE | `/api/tasks/:id` | � | empty or JSON |
| POST | `/api/planner/preview` | `{availableDailyMinutes}` | `Plan` |
| POST | `/api/planner/apply` | `{planId}` | persisted accepted `Plan` |
| GET | `/api/planner/current` | � | `Plan` or null; 404 also means no plan |

`Plan` has `id`, `availableDailyMinutes`, `explanation`, `items: [{taskId,start,end,risk,explanation}]`, and `unschedulable: [{taskId,reason}]`. `risk` is LOW or HIGH; times are ISO timestamps. Planner payload and response fields were not defined in the brief and are provisional frontend integration assumptions, not a confirmed shared interface. Apply must persist atomically; current must return that accepted plan. Preview must not alter deadlines. Server must revalidate task ownership, feasibility, stale previews, and parent relationships. Confirm cascade-delete behavior. Browser requests require backend CORS for the frontend origin.

Demo scheduling is a deterministic one-day earliest-deadline illustration, never represented as operational AI. It excludes work that exceeds capacity or deadline and does not persist accepted plans across reloads.

## Shared UI

AppLayout with sidebar and navbar; button/input design styles; TaskForm; Modal using native dialog focus handling; TaskCard; SubtaskList; Badge (status/priority); DeadlineBadge; ProgressBar; LoadingSpinner; EmptyState; ErrorMessage; AIRecommendationCard; ScheduleTimeline.

## Delivery and verification

See [FE-001-REPORT.md](FE-001-REPORT.md) for actual checks, files, and remaining blockers.

## Modular source architecture (FE-001-REFACTOR)

Pages now live in `src/modules/{auth,dashboard,tasks,planner,schedule}/pages/`. Task components and state are in `modules/tasks`; authentication state is in `modules/auth`. Dashboard sections are individual components. Generic UI and layouts are in `src/shared`, route configuration is in `src/routes`, and the development adapter is in `src/mocks/demo.ts`.

The central transport is `src/shared/api/client.ts`; feature API definitions are composed through `src/shared/api/api.ts` without duplicating token or demo state. CSS starts at `src/styles/index.css`, which preserves the original cascade across shared theme, global, responsive, and authentication fragments. The palette is in `src/shared/theme/tokens.css`.

Use `npm run format` to format files and `npm run format:check` to verify style. See [FE-001-REFACTOR-REPORT.md](FE-001-REFACTOR-REPORT.md) for the full migration map and preserved behavior. Earlier file lists in the original delivery report describe the original structure; the refactor report describes the current structure.

## Git delivery

Work is saved as separate commits for formatting tools (`a4c15f9`), demo login (`b875038`), teal/mint styling (`77dab55`), and modular refactoring/tests (`69fb28c`), followed by a documentation commit. The original foundation commit (`2fc15e5`) is retained. No push or deployment was performed.

## Welcome screens

The root URL `/` now checks the existing auth session and first-visit marker. Signed-out first-time visitors see the three-screen tour at `/welcome`; Skip/Get started records completion in localStorage and opens `/login`. Returning visitors go to login, and signed-in users go to the dashboard. To replay the tour, log out and open `/welcome` directly. Completing the tour does not create a user or start a demo session. Browser Back does not log out an authenticated user.
