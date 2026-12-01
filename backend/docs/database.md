# TaskFlow AI — Database Foundation

## Task Information

- Task ID: BE-001
- Branch: feature/database
- ORM: Prisma 7.10.1
- Database: Neon PostgreSQL
- Database branch: development

## Database Models

### User
Stores user information, unique email addresses, password hashes, and daily available time. The default daily availability is 240 minutes.

### Task
Stores main tasks and subtasks. Main tasks have a null parentTaskId. Subtasks reference their parent task.

Priority values: LOW, MEDIUM, HIGH.

Status values: TODO, IN_PROGRESS, DONE.

### PlanItem
Stores scheduled task intervals, task ownership, and plan versions.

## Relationships

- User → Task: one-to-many.
- Task → Subtask: one-to-many self-relation.
- User → PlanItem: one-to-many.
- Task → PlanItem: one-to-many.

Composite foreign keys protect against inconsistent task ownership. Restrictive deletion policies protect referenced records.

## Developer Setup

1. Navigate to the backend directory.
2. Run npm ci.
3. Copy .env.example to .env.
4. Configure an authorized development DATABASE_URL.
5. Run npx prisma migrate deploy.
6. Run npx prisma generate.

## Prisma Client

Generated client location: src/generated/prisma/client.ts.

Prisma 7 uses the PostgreSQL driver adapter @prisma/adapter-pg.

## Verification

- Prisma schema validation: PASS.
- Neon PostgreSQL connectivity: PASS.
- Migration status: Up to date.
- Prisma Client generation: PASS.
- Database relationship verification: PASS.
- TypeScript typecheck: PASS.
- Backend build: PASS.
- Existing backend tests: 64/64 PASS.
- Test transaction rollback: PASS.

## Backend Integration

### Backend Developer 2
Use the User model for authentication, registration, password hashing, and user settings.

### Backend Developer 3
Use the Task model for CRUD operations. Enforce ownership, positive subtask durations, and single-level subtask nesting. Handle dependent records explicitly before deleting tasks.

### Backend Developer 4
Use Task and PlanItem for scheduling, available-time calculations, and plan version management. Validate that plannedEnd is later than plannedStart.

## Security

Do not commit .env or database credentials. Use the development database for testing. Do not reset or run destructive migrations against existing databases.

## Known Limitations

Single-level task nesting and mandatory subtask durations require application-level validation.

Positive database relationships have been tested. Negative constraint tests and shared API contract compatibility require further verification.