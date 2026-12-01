# Tasks API (BE-003)

> **Status: not active yet.** The module is not registered in `src/routes/index.ts` because the Prisma Client on `main` has no `Task` or `PlanItem` model. The unified client is in `integration/full-project`. See [Activation](#activation).

Every endpoint requires `Authorization: Bearer <JWT>`. The owner always comes from `req.userId`.

| Method | Path | Success | Description |
|---|---|---|---|
| GET | `/api/tasks` | 200 | Main tasks with `subtasks`. Optional `status` and `priority` filters. |
| POST | `/api/tasks` | 201 | Create a main task, or a subtask if `parentTaskId` is set. |
| GET | `/api/tasks/:id` | 200 | One task with `subtasks` (empty for a subtask). |
| PATCH | `/api/tasks/:id` | 200 | Update task details or status. |
| DELETE | `/api/tasks/:id` | 204 | Delete a task that no other record uses. |

These are the agreed paths. `API_PREFIX` is `/api` in `integration/full-project`. On `main` it is still `/api/v1`, so there the registered module would be served at `/api/v1/tasks`.

## Fields

| Field | Create | PATCH |
|---|---|---|
| `title` | Required, not empty after trimming | Optional, same rule |
| `deadline` | Required ISO 8601 timestamp with `Z` or an offset. Past deadlines are allowed. | Optional, not `null` |
| `description` | Optional, may be `null` | Optional, `null` clears it |
| `estimatedMinutes` | Integer from 1 to 2147483647. Required for subtasks. | Optional, not `null` |
| `priority` | `LOW`, `MEDIUM` or `HIGH`. Database default: `MEDIUM`. | Optional |
| `status` | `TODO`, `IN_PROGRESS` or `DONE`. Database default: `TODO`. | Optional |
| `parentTaskId` | Omitted or `null` for a main task | Optional. Must match the stored value, or the request returns 400. |

Unknown body or query fields, `userId` and empty PATCH requests are rejected. Text must not contain null characters.

## Rules

- A subtask's parent must be a main task owned by the same user. Only one nesting level is allowed.
- A subtask deadline may equal its parent's deadline but cannot be later. This is also checked when either deadline changes. Other deadlines are never adjusted automatically.
- **Deletion never cascades or detaches records.** Deleting a task that has subtasks or plan items returns 409 and changes nothing. Deleting a subtask does not affect its parent or siblings.
- Writes use Serializable transactions. After a conflict, the whole transaction is retried, up to 3 attempts in total. If the conflict continues, the API returns 409.

Errors use the shared format `{ "error": { "code", "message", "details"? } }`:

| Status | Meaning |
|---|---|
| 400 | Invalid input |
| 401 | Missing or invalid token, or the token's user no longer exists when creating a main task |
| 404 | Task or parent is missing or belongs to another user |
| 409 | Business rule or concurrent update conflict |

## Provisional decisions

These need team confirmation:

- **Database contract:** field rules follow `feature/database` (commit `eeea10f`). `integration/full-project` has the same Task and PlanItem fields, but `main` does not have these models yet.
- **Filtering:** a main task is returned with all its subtasks if it or any subtask matches. With both filters, the same task must match both.
- **Responses:** there is no envelope. Only GET responses include `subtasks`. Lists are ordered newest first by `createdAt`, then by `id`.
- **Statuses:** parent and subtask statuses are independent.
- **Deletion and concurrency:** the rules above are BE-003 proposals.
- **Planner incompatibility:** a main task's `estimatedMinutes` may be `null`, but the planner currently rejects its whole input if any task has no estimate. This must be resolved before the two are connected.
- **Frontend list format:** the frontend expects one flat list that includes subtasks, but `GET /api/tasks` nests them in `subtasks`. One side must change, or subtasks will not appear in the UI.
- **Frontend error messages:** the frontend reads `body.message`, but the shared backend format uses `body.error.message`. Until this is fixed, the UI shows a generic error.

## Activation

1. The team reviews and merges the unified Prisma setup and the `/api` prefix from `integration/full-project` into `main`. The database owner must first confirm the migration plan for databases that already use the `feature/database` migration, because the unified history replaces it.
2. Update this branch from `main`, run `npm ci`, and generate Prisma Client.
3. Add the following to `src/routes/index.ts`, and keep the existing modules:

   ```ts
   import { createPrismaTaskStore } from '../modules/tasks/tasks.prisma-store.js';
   import { createTasksRouteModule } from '../modules/tasks/tasks.routes.js';
   import { prisma } from '../prisma.js';

   const tasksRouteModule = createTasksRouteModule(createPrismaTaskStore(prisma));
   // Add tasksRouteModule to the routeModules array.
   ```

   If this does not compile, the client does not match the contract. Do not add a type cast.
4. Run the type check, build and all tests. Then test ownership, deletion restrictions and concurrent writes on an **isolated** PostgreSQL database.

## Tests

API tests use the real routes, validation, service, error handler and JWT middleware with in-memory storage. Store tests use a mocked Prisma Client. **No test in this module connects to PostgreSQL.**
