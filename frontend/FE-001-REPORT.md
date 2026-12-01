# FE-001 delivery report

> Latest update: visual-only teammate design integration is committed on `design/teammate-ui-integration`. The FE-001 and refactor history below remains unchanged; see the final section for current design files and verification. No push or merge.

## Latest Git delivery status - 2026-12-01

The pending work has now been saved as separate task commits on feature/frontend. The original foundation commit was retained. Earlier statements about uncommitted work below describe the state before this Git update and are superseded by this section.

| Commit | Task |
| --- | --- |
| `2fc15e5` | Original frontend foundation, including Login/Register and all six interface groups |
| `a4c15f9` | Prettier configuration and formatting commands |
| `b875038` | Development-only Try Demo login and explicit demo labeling |
| `77dab55` | Shared teal/mint design system and split-screen authentication styling |
| `69fb28c` | Feature-based modular architecture, migrated tests, and encoding cleanup |
| This documentation commit | Consolidated reports, setup instructions, architecture map, and Git delivery status |

The demo and palette commits were independently exported for verification: each passed TypeScript, production build, and the existing demo regression test. The final modular source retains the previously passing two-test suite, formatting check, and production build. Temporary verification copies were removed. No push, deployment, or backend changes were made. Commit boundaries were prepared without replacing the current working source files or rewriting the original foundation commit.


Assigned developers: Joud & Jana
Branch: `feature/frontend`
Overall: **BLOCKED for full acceptance** pending browser verification and backend integration. Frontend source, TypeScript checks, and production build: **PASS**.

## Interface checklist

- [x] Login & Register
- [x] Dashboard
- [x] My Tasks
- [x] Task Details & Subtasks
- [x] AI Planner
- [x] My Schedule

All interfaces implemented in source. This checklist does not claim browser or backend integration verification.

## Files created

- Root `.gitignore`.
- `frontend/package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `.gitignore`, `.env.example`.
- `frontend/src/main.tsx`, `styles.css`, `vite-env.d.ts`, `state.tsx`.
- `frontend/src/api/types.ts`, `client.ts`, `demo.ts`.
- `frontend/src/components/ui.tsx`.
- `frontend/src/pages/Auth.tsx`, `Tasks.tsx`, `Planner.tsx`.
- `frontend/tests/demo.test.mjs`, `frontend/tests/demo-login.test.mjs`, `README.md`, this report.

No backend or Prisma files created or modified. No secrets or local env files committed. New local repository initialized because the supplied workspace was empty. No remote configured; no push performed.

## Dependencies

88 packages installed including transitive dependencies. Runtime: React, React DOM, React Router DOM, Lucide React. Development: TypeScript, Vite, React Vite plugin, React type definitions, Tailwind CSS and its Vite plugin. Exact installed versions are in package-lock.json.

## Actual commands and results

- Repository inspection: Get-ChildItem, rg --files, git status/branch. Workspace empty; initial Git discovery tried inaccessible parent. No existing project/contract found.
- `git init -b feature/frontend .`: PASS.
- Initial setup command used a duplicated relative path; corrected before implementation.
- Initial npm install without package.json: failed; corrected setup.
- `npm.cmd install --no-audit --no-fund --cache .npm-cache`: sandbox requests failed EACCES; interrupted and reran with approved escalation. PASS: 88 packages installed.
- `npm.cmd run typecheck`: PASS, zero TypeScript errors.
- Initial `npm.cmd run build`: sandbox config loader failed access to parent directories; approved rerun PASS. Original foundation output: Vite 6.4.6, 1597 modules, JS 304.97 kB (94.98 kB gzip), CSS 23.39 kB (6.34 kB gzip). Latest build results appear below.
- `node --test tests/demo.test.mjs`: PASS, one integration-style development-adapter test with assertions for hierarchy, parent status independence, capacity, overdue exclusion, deadlines, preview rejection, acceptance/current plan, and deletion.
- Historical foundation preview: `$env:VITE_DEMO_MODE='true'; npm.cmd run dev -- --port 5173` started Vite successfully. This environment flag is now obsolete; use the development-only Try Demo button instead. The owned preview server was stopped after checks.
- Node fetch checks: `/login`, `/register`, `/dashboard`, `/tasks`, `/tasks/example`, `/ai-planner`, `/schedule` all returned HTTP 200 containing the Vite entry. This verifies SPA serving, not rendered route behavior.
- Browser preview attempt through available CUA tool: BLOCKED, “browser access host is unavailable.” No screenshots, browser form tests, visual responsive checks, or rendered navigation checks could be completed.
- Fetch `http://localhost:3000/api/auth/me`: BLOCKED, ECONNREFUSED. No real backend integration passed.

## Real APIs and demo scope

All authentication, task, and planner functions have real Fetch adapters with bearer authorization, timeouts, error states, and protected routes. **None has been verified against a live backend.** No production fake statistics or successful AI responses are supplied.

Development-only demo mode covers auth, task CRUD, preview/apply/current, and in-memory sample data; it is explicitly labeled and cannot be selected in production. Automated test results apply only to this demo adapter, not real services or browser interactions.

## Remaining dependencies and checks

- Backend team must confirm provisional direct response shapes, planner fields, task listing/subtask inclusion, deletion behavior, CORS, and empty current-plan behavior. See README's endpoint table and src/api/types.ts.
- Start the real backend and verify registration, login, token expiry, task persistence/ownership, CRUD, planner loading/success/unavailable states, impossible schedules, acceptance persistence, and schedule retrieval.
- Complete desktop/tablet/mobile browser QA, keyboard navigation, form validation, modal interactions, search/filter behavior, all routes, and responsive overflow checks once the browser host is available.
- UI accepts a preview containing schedulable items while clearly listing excluded tasks. The backend must reject infeasible or stale applied plans; it must never silently move deadlines.

Foundation commit SHA: `2fc15e572bf96e24f41c43c0a53d4c2c336f0b5b` (`feat(frontend): build TaskFlow interfaces and typed API foundation`). Later demo-login, palette, and report changes are working-tree changes and are not included in that commit. No subsequent commit or push has been performed.


## Consolidated update - 2026-12-01

This report now covers all three implementation stages: frontend foundation, development demo login, and green/mint design-system update. Source implementation and build are ready; full backend and visual acceptance remain blocked as described above. No claim of operational AI or verified backend integration is made.

### Implemented pages and behavior

| Interface | Routes | Implemented behavior |
| --- | --- | --- |
| Login and Register | `/login`, `/register` | Required fields, email/password validation, password visibility, loading/errors, registration name, navigation, real authentication, development-only Try Demo on login |
| Dashboard | `/dashboard` | User greeting; main-task totals, completed/active/due-soon/overdue counts; focus list; upcoming deadlines; completion progress; planner entry |
| My Tasks | `/tasks` | Main task list; create/edit/delete with confirmation; completion toggle; title search; status/priority filters; expandable subtasks |
| Task Details | `/tasks/:id` | Description, deadline, priority, status, subtask list and actions, progress, remaining estimated work, back navigation |
| AI Planner | `/ai-planner` | Daily capacity, workload, preview request, suggested task order/times, explanations, risks, excluded work, accept/keep current actions, loading/errors |
| My Schedule | `/schedule` | Accepted current plan, local-date groups, start/end times, task status, deadlines, scheduled/available time, empty/error/loading states |

Task rules: one subtask level; parentTaskId links child to parent; the form rejects a subtask deadline after its parent deadline. Completing a subtask does not complete its parent. Parent progress uses completed subtasks. Remaining workload counts unfinished subtasks instead of double-counting their parent estimate. Dashboard totals count main tasks; due soon means within the next 72 hours. Display dates use the browser timezone.

### Shared architecture and components

React Hooks and Context manage authentication and task data. React Router provides navigation and protected pages. Fetch functions provide typed auth, task, and planner integration, with bearer tokens, a 20-second timeout, and errors. VITE_API_BASE_URL is the public backend origin. Real tokens live in sessionStorage and are cleared on logout/401; passwords are not saved.

Reusable UI: AppLayout, sidebar, navbar, button/input styles, TaskForm, native-dialog Modal, TaskCard, SubtaskList, status/priority Badge, DeadlineBadge, ProgressBar, LoadingSpinner, EmptyState, ErrorMessage, AIRecommendationCard, ScheduleTimeline. No additional state-management or calendar framework was added.

API functions: login, register, me, tasks, task, create, update, remove, preview, apply, current. The endpoint paths follow the supplied task. Request/response shapes are provisional where the brief did not define them; README contains the complete endpoint table and planner assumptions. No new endpoint was invented.

### Development-only Try Demo login

- Run `npm run dev`, visit `/login`, and select **Try Demo**. No credentials, environment flag, or backend request is needed.
- A separate demo session supplies mock user/task data and task CRUD plus planner preview/apply/current through `src/api/demo.ts`.
- A tab-scoped sessionStorage marker restores demo access after reload. Task changes and accepted plans remain in memory and reset on reload.
- Logout exits demo mode. Ordinary login/registration explicitly select the real API; protected routes still require a user.
- Workspace banners and AI recommendation labels disclose mock data and illustrative recommendations.
- Demo planning is deterministic, not operational AI. It respects the sample daily capacity and unchanged deadlines, and lists work that does not fit.
- Production ignores saved demo markers and cannot enable the adapter. The Try Demo button and mock adapter/sample data are excluded from the production bundle.
- `VITE_DEMO_MODE` is no longer used and was removed from `.env.example`.

Files updated for this stage: `src/api/client.ts`, `src/state.tsx`, `src/pages/Auth.tsx`, `src/components/ui.tsx`, `src/styles.css`, `.env.example`, `README.md`; added `tests/demo-login.test.mjs`.

### Shared green and mint design system

The following tokens are defined in `src/styles.css` using Tailwind's `@theme`, making them available to global CSS and Tailwind utilities.

| Token | Value | Purpose |
| --- | --- | --- |
| `--color-primary` | `#2A695E` | Primary buttons, deep teal sidebar, links, progress |
| `--color-primary-hover` | `#21574E` | Hover states and darker teal surfaces |
| `--color-secondary` | `#7DA99E` | Secondary accents and borders on dark surfaces |
| `--color-background` | `#E9F4F0` | Soft mint page/auth backgrounds |
| `--color-accent` | `#B9DDD1` | Mint accents, highlighted navigation, recommendation cards |
| `--color-card` | `#FBFDFC` | Off-white cards and form surface |
| `--color-heading` | `#193D35` | Headings and strong text |
| `--color-border` | `#D5E5DF` | Shared borders and separators |
| `--color-muted` | `#6B857D` | Requested muted palette color |
| `--color-text-muted` | `#455F57` | Darker companion for readable small text |
| `--color-white` | `#FFFFFF` | Inputs and primary-button text |
| `--color-error` | `#A53636` | Errors, overdue indicators, destructive actions |
| `--color-error-soft` | `#FFF0ED` | Error surface |
| `--color-error-border` | `#EFCDC5` | Error border |
| `--color-warning` | `#785817` | Warning text |
| `--color-warning-soft` | `#FFF4D6` | Warning/demo notice surface |
| `--color-warning-border` | `#E8D3A3` | Warning border |

Shared shadow, overlay, and focus-ring tokens are also defined. Legacy green/muted/border variables point to the shared colors. The dashboard's conic progress ring references theme variables instead of literal brand colors.

Applied identity across login, register, dashboard, tasks, details, planner, schedule, navigation, forms, badges, dialogs, cards, progress, timelines, and loading/empty states. Blue status accents were replaced with teal/mint; semantic red and amber were preserved. Rounded corners, clean typography, and subtle shadows remain consistent.

Authentication design: split-screen desktop/tablet layout; deep teal left panel with TaskFlow AI branding, decorative floating task cards and the headline **"Organize your tasks efficiently."**; soft mint right panel with centered off-white form, white inputs, deep teal buttons. Decorative cards are hidden from assistive technology. Mobile uses a single-column form and hides the story panel.

Existing responsive breakpoints cover desktop, tablet, and mobile; focus indicators and reduced-motion rules remain. Representative contrast calculations: white on primary 6.40:1; background-colored sidebar text on primary 5.69:1; heading on background 10.60:1; darker muted text on mint accent 4.73:1. These checks do not replace a full accessibility/browser audit.

Visual-stage files changed: `src/styles.css`, `src/pages/Auth.tsx`, and the progress-ring styling in `src/pages/Tasks.tsx`. No API integration, authentication logic, routes, data contracts, or backend files were changed during this styling stage.

### Latest actual verification results

| Check | Result | Scope/limit |
| --- | --- | --- |
| `npm run typecheck` | PASS | TypeScript checks after demo login and auth decoration changes |
| `npm test` | PASS: 2 tests, 0 failures | Ran after demo-login changes; styling-only changes were built afterward |
| Demo adapter test | PASS | Hierarchy, independent parent status, capacity, overdue exclusion, unchanged deadlines, stale preview rejection, acceptance/current plan, deletion |
| Demo login isolation test | PASS | Mock selection, no backend calls for mock data, restoring real API, bearer header, production ignoring demo markers |
| Production bundle inspection after demo changes | PASS | No Try Demo label, demo account email, or sample task title |
| Final `npm run build` after palette/contrast changes | PASS | Includes TypeScript; Vite 6.4.6, 1596 modules; completed in 2.14 seconds |
| Final build output | PASS | JS 304.92 kB / 94.86 kB gzip; CSS 29.89 kB / 6.86 kB gzip; index.html 0.36 kB |
| Representative text contrast checks | PASS after adjustments | Selected key foreground/background pairs only |
| In-browser visual, responsive, and interaction QA | BLOCKED/unverified | Browser access host unavailable in earlier attempt; no subsequent visual verification |
| Live backend and AI integration | BLOCKED/unverified | Backend auth/me probe returned ECONNREFUSED; shared contract not present |

Vite builds required approved execution outside the filesystem sandbox because config loading attempted parent-directory reads. Successful final builds are recorded above. No additional dependencies were needed for demo login or the palette update.

### Current delivery status and handoff

- **PASS:** frontend source for all six interfaces, shared components, development demo access, design tokens and new visual identity, automated demo checks, production build.
- **BLOCKED for full acceptance:** real authentication/task/planner integration and browser QA. Do not treat mock test results or HTTP 200 route serving as verified live functionality.
- Backend team must confirm direct response envelopes, planner request/response fields, task/subtask listing, cascade deletion, CORS, stale-plan handling, and accepted-plan persistence.
- Complete desktop/tablet/mobile and keyboard tests when browser tooling is available.
- Foundation commit remains `2fc15e572bf96e24f41c43c0a53d4c2c336f0b5b`; subsequent demo, styling, and this documentation update are not yet committed. No push or deployment was performed.
- This update modifies documentation only. No application code or backend changes were made while consolidating this report.

Run locally:

```powershell
cd frontend
npm install
npm run dev
# Open /login and select Try Demo for mock-data preview.
```

For a real backend, configure `VITE_API_BASE_URL` using `.env.example` and use ordinary login. Verification commands are `npm run typecheck`, `npm test`, and `npm run build`. Production hosting requires SPA fallback to index.html. See README for full provisional API details.

## FE-001-REFACTOR - completed structural update

The current source map is documented in [FE-001-REFACTOR-REPORT.md](FE-001-REFACTOR-REPORT.md). The original file lists above are historical; combined pages, components/ui.tsx, state.tsx, src/api, and styles.css have now been replaced by feature modules, shared code, routes, styles, and mocks.

- Independent pages now live in `src/modules/{auth,dashboard,tasks,planner,schedule}/pages/`. Dashboard sections are separate components.
- Generic components are in `src/shared/components/`; layouts are in `src/shared/layouts/`.
- The single auth provider and single task provider live in their feature hooks; mounting order and state behavior remain unchanged.
- Fetch transport is centralized in `src/shared/api/client.ts`, with feature endpoint functions composed through `src/shared/api/api.ts`. Types are canonical in each owning module; no endpoint or data contract changes.
- The demo adapter is now `src/mocks/demo.ts`. Production still excludes demo access and sample data.
- The full green/mint palette documented above now lives in `src/shared/theme/tokens.css`. `src/styles/index.css` imports the CSS fragments in their original cascade order. The final built CSS is byte-for-byte identical to the pre-refactor baseline, including existing uncommitted style changes.
- Prettier is a development-only dependency; source, JSX, CSS, and tests are consistently formatted. Verified corrupted punctuation was corrected.
- Existing working-tree changes were preserved. Old combined files were removed only after all migrated imports were verified.

Final verification actually executed:

| Command/check | Result |
| --- | --- |
| Baseline `npm run build`, `npm test`, `npm run typecheck` | PASS before moving files |
| Final `npm run typecheck` | PASS |
| Final `npm test` | PASS: 2 tests, 0 failures; includes real API URL/method/body/bearer regression assertions with intercepted Fetch |
| Final `npm run format:check` | PASS |
| Final `npm run build` | PASS; Vite 6.4.6, 1627 modules, 1.72 seconds |
| Production output | JS 305.49 kB / 95.06 kB gzip; CSS 31.92 kB / 7.27 kB gzip |
| Final CSS comparison | Byte-for-byte identical to baseline |
| Context-definition scan | Exactly one AuthContext and one TaskContext |
| Source encoding scan | No replacement-character or known corrupted encoding sequences remain |
| Production demo-content scan | Try Demo, sample email, and sample task title excluded |

No backend changes, new endpoint, push, deployment, or refactor commit. Browser/live-backend verification limits remain as previously documented. Temporary migration scripts and baseline comparison files were removed after verification.

## UI design integration ONLY - 2026-12-01

Branch: `design/teammate-ui-integration`, created from the clean `feature/frontend` working tree at `a47b417`. No existing work was discarded. Source-of-truth functionality remains this project; the teammate repository was inspected only as a visual reference.

Reference: https://github.com/janasweity/taskflow-frontend
Reference revision: `a2345a1aa233b98e53c604428445e571d2e9a8ef`
Temporary checkout outside the main project: `C:\Users\Joud\AppData\Local\Temp\taskflow-design-reference-b52c03ce17054effbbb9d89cf8885a52`.

The reference checkout remains at that revision with a clean working tree. No install, modification, push, or merge was performed in it. Its FE-002 logic, mock data, routes, notifications, task features, onboarding, and planner behaviors were not copied.

### Visual changes

- Adapted the reference mint/sage/deep-teal palette, frosted-glass surfaces, large rounded cards, pill buttons and badges, strong rounded typography, soft background color blobs, and decorative depth.
- Restyled the existing sidebar and navbar while keeping all current links, props, callbacks, and mobile drawer behavior. Did not add the reference notification system, bottom navigation, or floating task actions.
- Applied the identity to existing dashboard statistics, recommendation hero, focus/progress/deadline cards, task rows, subtask lists, details, planner, schedule timeline, dialogs, forms, empty/error/loading states, and demo notices.
- Restyled Login/Register using the reference illustration and composition. Existing field validation, submit handlers, password visibility, Try Demo, and redirects are untouched. The illustration is a decorative CSS background on the existing aria-hidden element.
- Copied only the static `mobile-tasks.svg` illustration into the existing shared theme folder. Its embedded attribution to Katerina Limpitsouni / unDraw is preserved. No active script or external image reference was found in the SVG.
- Nunito is loaded using the same Google Fonts CSS URL as the reference. System fonts remain the fallback if the network/font service is unavailable. No npm package or dependency was added.
- Added CSS-only dark appearance through `prefers-color-scheme: dark`. No theme state, storage, handler, or toggle was added. The reference itself supplied the light visual direction; dark appearance is a companion using our existing semantic color roles.
- Added responsive presentation adjustments at 1200px, 900px, 680px, and 420px. Existing controls remain functional; the narrowest toolbar hides only the noninteractive date. Reduced-motion preferences disable decorative animation and hover transforms.

### Complete modified-file list

| File | Change |
| --- | --- |
| `frontend/index.html` | Nunito stylesheet and font-host preconnections; no entrypoint or route changes |
| `frontend/src/shared/theme/tokens.css` | Reference palette, font, glass/shadow roles, and system-dark color tokens |
| `frontend/src/shared/theme/identity.css` | Shared shell, navigation, cards, buttons, fields, task/details/planner/schedule presentation and visual animation |
| `frontend/src/shared/theme/contrast.css` | Final semantic text contrast for auth and sidebar |
| `frontend/src/modules/auth/styles/auth-theme.css` | Auth composition, decorative illustration, glass form, typography and visual field styling |
| `frontend/src/styles/responsive-auth.css` | Responsive presentation, existing mobile drawer appearance, sidebar scrolling and reduced motion |
| `frontend/src/shared/theme/reference-auth.svg` | New static visual asset copied from the reference, with original attribution |
| `frontend/FE-001-REPORT.md` | This scope, source, modified-file list, results and review limits |

No TypeScript or JSX file changed. No functions, event handlers, props, bindings, API clients/endpoints/contracts, authentication, hooks, contexts, state management, task/subtask/planner/schedule logic, routes, backend/database, package manifests, or modular folder structure changed. No application feature was added or removed, and FE-002 was not started.

### Actual verification

| Check | Result |
| --- | --- |
| Working-tree inspection before editing | Clean; `feature/frontend` at `a47b417` |
| `npm run typecheck` | PASS |
| `npm test` | PASS: 2 existing tests, 0 failures |
| `npm run format:check` | PASS before the final CSS-only adjustment; changed CSS was subsequently formatted with the existing Prettier |
| Final `npm run build` | PASS; includes TypeScript; Vite 6.4.6, 1627 modules, 1.83 seconds |
| Production output | index.html 0.68 kB; SVG 8.15 kB; CSS 49.36 kB / 10.46 kB gzip; JS 305.49 kB / 95.06 kB gzip |
| Source-scope comparison against `a47b417` | All 47 tracked TypeScript/TSX/config and package-manifest files unchanged; Git diff shows no test or logic changes |
| Representative text contrast | PASS: primary button 6.33:1; muted light 5.30:1; muted mint 4.83:1; hero secondary 5.16:1; dark card 7.61:1; dark mint 6.33:1; light/dark error and warning pairs above 4.5:1 |
| `git diff --check` before commits | PASS |
| Reference repository status | Clean and unchanged at the recorded revision |
| Browser visual/interaction verification | NOT VERIFIED: browser access host unavailable; native Chrome inspection was stopped by Computer Use because it could not confidently determine the current browser URL on Windows |
| Real backend integration | Not exercised by this visual-only task; no new claim of backend verification |

Contrast calculations and successful compilation do not replace screenshots, mobile overflow checks, keyboard checks, or visual verification in a browser. No claim of pixel-perfect matching is made without that inspection.

### Local commits and approval boundary

- `5521441` - `style(frontend): integrate teammate glass and mint visual identity`
- `940869d` - `style(auth): adopt reference illustration and Nunito typography`
- A separate documentation commit saves this report and source attribution.

Changes are local on the separate design branch. No push, merge, deployment, or FE-002 work was performed. Push requires the user's later approval.

## Authorized welcome-screen follow-up - 2026-12-01

Following the visual-only integration, the user explicitly authorized transferring the reference welcome screens. This follow-up is isolated on `feature/welcome-onboarding`, based on `design/teammate-ui-integration`; it intentionally adds welcome UI and entry routing beyond the earlier visual-only scope.

- Added three welcome screens inspired by the reference: task organization, deadline visibility, and reviewing an adaptable schedule. Existing illustration and shared design tokens are reused.
- Added Next, Previous, Skip, slide indicators, horizontal swipe/scroll, and left/right keyboard navigation. Decorative examples are aria-hidden; no reference mock data or scheduling engine was copied.
- New `/` entry routing waits for the existing auth check: signed-in users go to `/dashboard`; new signed-out visitors go to `/welcome`; returning visitors who completed the tour go to `/login`.
- `/welcome` can be visited directly while signed out to replay the tour. Signed-in users are redirected to `/dashboard`, consistent with the existing guest-page behavior.
- Skip/Get started record `taskflow.onboarded=1` in localStorage, then open the existing login page. The existing login page links to registration. A memory fallback allows completion if storage is blocked.
- Existing login/register handlers, authentication context, protected page behavior, API clients/contracts, task/subtask/planner/schedule logic, backend, and dependencies remain unchanged. Browser Back does not log out a signed-in user; Logout remains the correct way to return to the login form.
- Introductory copy describes actual deadline visibility rather than claiming a new notification feature. The planner illustration is explicitly labeled as an illustration, not a generated AI plan.

Files: `src/modules/auth/pages/WelcomePage.tsx`, `src/modules/auth/utils/onboarding.ts`, `src/modules/auth/styles/auth-theme.css`, `src/routes/EntryRedirect.tsx`, `src/routes/AppRoutes.tsx`, `tests/onboarding.test.mjs`, README, and this report.

Verification: TypeScript PASS; all 4 tests PASS (existing demo/API isolation tests plus onboarding persistence and blocked-storage fallback); Prettier format check PASS; production build PASS (Vite 6.4.6, 1630 modules, 2.60 seconds, JS 310.37 kB / 96.25 kB gzip, CSS 55.56 kB / 11.68 kB gzip); Git whitespace check PASS. Browser screenshots, swipe, and rendered navigation were not verified through browser automation.

The welcome implementation is saved in a separate local feature commit; documentation follows in its own commit. No push, merge, deployment, or FE-002 work.
Feature commit: `a375c9f` - `feat(auth): add first-visit welcome screens and entry routing`.
