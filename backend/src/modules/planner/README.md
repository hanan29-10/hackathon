# Planner scheduling engine (BE-004)

A pure, deterministic TypeScript service with no database, HTTP, clock or LLM dependencies.

```ts
import { generateSchedule } from './modules/planner/index.js';
const plan = generateSchedule(input); // throws PlannerValidationError (400) on bad input
```

## Input (validated with Zod: `planner.schema.ts`)

| Field | Notes |
|---|---|
| `now` | ISO-8601 **with offset**. Injected by the caller; the engine never reads the clock. |
| `timeZone` | IANA zone (e.g. `Asia/Riyadh`). Working days are computed in this zone. |
| `dailyAvailableMinutes` | Cap on **all** work per local day, including existing planned work. |
| `workdayStartTime` | `HH:mm`, default `09:00`. Window = `[start, start + dailyAvailableMinutes)`. Must end by midnight. |
| `workingDays` | 0=Sun … 6=Sat, default every day. |
| `horizonDays` | Default 30, max 366. |
| `atRiskBufferMinutes` | Default 60. On-time tasks with less slack are reported as `AT_RISK`. |
| `tasks[]` | `id, parentTaskId?, title?, status (TODO/IN_PROGRESS/DONE/CANCELLED), priority (LOW/MEDIUM/HIGH/URGENT), estimatedMinutes (remaining, integer > 0), deadline?` |
| `existingPlannedWork[]` | `{ start, end, taskId?, label? }`: fixed busy time that the engine never overlaps. |

## Output (`PlannerResult` in `planner.types.ts`)

`orderedTaskIds`, `scheduledTasks[]` (proposedStart/End, slots, riskStatus, slackMinutes, reasons),
`unschedulableTasks[]`, `excludedTasks[]`, `deadlineConflicts`, `dailyLoad[]`, and a `summary`
(`totalRequiredMinutes`, `availableWorkingMinutes`, `capacityShortfallMinutes`, counts).
All timestamps are UTC ISO strings. Every decision carries a `ReasonCode` and a human-readable message.

## Algorithm: EDF + priority tie-break + priority-aware deferral

This is a heuristic. It is **not** globally optimal.

1. Exclude `DONE`/`CANCELLED`.
2. Build per-day working windows in the user's zone, starting at `now` (rounded up to the minute). Existing work is subtracted and counted against the daily cap.
3. Sort tasks that have a deadline: deadline ↑, priority ↓, id ↑ (deterministic).
4. Append the tasks in that order. If an appended task would be late, try deferring accepted tasks of **strictly lower** priority (lowest first, then longest). Commit the deferral only if it rescues the task, then put back any deferral that turned out unnecessary. Otherwise defer the late task itself. Tasks already past their deadline are deferred immediately. This is a priority-aware Moore–Hodgson variant.
5. Final order: on-time set (EDF), then deferred (EDF, late but as early as possible), then no-deadline tasks (priority ↓, id ↑).
6. Place the tasks back-to-back in the earliest free minutes. Tasks may split across days but never interleave. A task that cannot fully fit in the horizon is `unschedulable` and consumes no time.

Deadlines are never modified. They are echoed unchanged, normalised to UTC.

## MVP data compatibility

- **Enums:** the approved values (`TODO / IN_PROGRESS / DONE`, `LOW / MEDIUM / HIGH`) are all accepted. `CANCELLED` and `URGENT` are optional planner-internal extras that no other module has to use.
- **Prisma rows:** `deadline`, `now` and existing-work times may be `Date` objects or ISO strings with an offset. Extra columns (`userId`, `description`) are ignored.
- **Required settings:** `now`, `timeZone`, `dailyAvailableMinutes` (from `User`) and `tasks`. Everything else has a default: `workdayStartTime 09:00`, every day a working day, `horizonDays 30`, `atRiskBufferMinutes 60`, and no existing work.
- **`timeZone`** has no default and no column in the MVP `User` model. The caller has to supply it, for example from the client's `Intl` time zone. This is pending a PM decision.
- **Parent tasks:** a task that has subtasks in the same input is not scheduled itself (`PARENT_TASK_HAS_SUBTASKS`). Its subtasks carry the work, so minutes are never counted twice. A parent's deadline is not pushed down onto its subtasks.
- **IN_PROGRESS:** the MVP has no remaining-time field, so the full `estimatedMinutes` is scheduled. This overestimates rather than inventing remaining-time data.

## HTTP endpoints (BE-005)

All of these require `Authorization: Bearer <token>`.

| Method | Path | Body | Result |
| --- | --- | --- | --- |
| POST | `/api/planner/preview` | `{ "timeZone": "Asia/Riyadh" }` | `{ proposal, schedule, tasksMissingEstimate, advice }`. Read-only. |
| POST | `/api/planner/apply` | `{ "proposalId", "confirm": true, "items"? }` | `201` and the accepted plan (PlanItems written in one Serializable transaction) |
| GET | `/api/planner/current` | none | The latest accepted plan, or `{ planVersion: null, acceptedAt: null, items: [] }` |

**How apply is verified:**
- `proposal.id` is a JWT signed with a key derived from `JWT_SECRET`. It is not a login token, and it expires after 15 minutes.
- It pins the engine clock, the time zone, a fingerprint of the user's tasks and availability, the latest plan version, and a hash of the items.
- Apply re-runs `generateSchedule()` on current data. It accepts only if everything matches and the independent checks pass: ownership, no overlaps, daily limit, at least one item.
- Errors:
  - `PROPOSAL_INVALID` (400): the token was modified.
  - `PROPOSAL_MODIFIED` (400): the echoed items differ.
  - `PROPOSAL_NOT_OWNED` (403)
  - `PROPOSAL_EXPIRED` (409)
  - `PROPOSAL_STALE` (409)
  - `PLAN_CONFLICT` (409): a concurrent apply won.
  - `EMPTY_PLAN` (422)

**Advisor:** no AI provider is approved, so `advice` comes from the rule-based fallback (`source: "DETERMINISTIC_FALLBACK"`, `aiGenerated: false`). A failing provider can never break scheduling.

**Data mapping:**
- A main task with subtasks is never scheduled itself.
- A leaf task without `estimatedMinutes` is listed in `tasksMissingEstimate` and not scheduled.
- `DONE` tasks are excluded.
