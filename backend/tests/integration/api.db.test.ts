/**
 * REAL POSTGRESQL + HTTP INTEGRATION TESTS (BE-001/002/003/005/006 together).
 *
 * Runs only when TEST_DATABASE_URL points at an ISOLATED local test database
 * whose name ends in `_test` or `_it`, with migrations already applied
 * (`npx prisma migrate deploy`). Otherwise the whole suite is skipped.
 * It never resets or truncates anything: it only deletes the rows it created.
 *
 *   TEST_DATABASE_URL=postgresql://user@localhost:5432/taskflow_it npm run test:db
 */
import { randomUUID } from 'node:crypto';
import { sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * The frontend adapters are loaded through Vite at runtime (they use
 * import.meta.env and bundler-style imports). They are imported by a runtime
 * path so the backend typechecker does not compile frontend sources; the
 * minimal shapes below describe what this test relies on.
 */
const FRONTEND_SRC = new URL('../../../frontend/src/', import.meta.url);
const frontendModule = <T>(relative: string): Promise<T> =>
  import(/* @vite-ignore */ fileURLToPath(new URL(relative, FRONTEND_SRC)).split(sep).join('/')) as Promise<T>;
interface FeTask { id: string; title: string; status: string; parentTaskId: string | null }
interface FeTaskInput { title: string; description: string; parentTaskId: string | null; deadline: string; estimatedMinutes: number; priority: string; status: string }
interface FePlan { id: string; availableDailyMinutes: number; explanation: string; items: { taskId: string; start: string; end: string }[] }
interface FrontendAuthApi {
  register(name: string, email: string, password: string): Promise<{ accessToken: string; user: { email: string } }>;
  me(): Promise<{ email: string }>;
}
interface FrontendTasksApi {
  tasks(): Promise<FeTask[]>;
  task(id: string): Promise<FeTask>;
  create(data: FeTaskInput): Promise<FeTask>;
  update(id: string, data: Partial<FeTaskInput>): Promise<FeTask>;
  remove(id: string): Promise<void>;
}
interface FrontendPlannerApi {
  availability(): Promise<number>;
  preview(minutes: number): Promise<FePlan>;
  apply(planId: string): Promise<FePlan>;
  current(): Promise<FePlan | null>;
}
interface FrontendClient { setToken(token: string | null): void; ApiError: new (...args: never[]) => Error }

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL ?? '';
function isSafeTestDatabase(url: string): boolean {
  try {
    const parsed = new URL(url);
    const name = parsed.pathname.replace(/^\//, '');
    return ['localhost', '127.0.0.1', '::1', '[::1]'].includes(parsed.hostname) && /(_test|_it)$/.test(name);
  } catch {
    return false;
  }
}
const enabled = isSafeTestDatabase(TEST_DATABASE_URL);

type App = import('express').Express;
let app: App;
let prisma: typeof import('../../src/prisma.js').prisma;
let resetLimiter: () => void;
const createdEmails: string[] = [];
const TZ = 'Asia/Riyadh';
const inDays = (days: number, hourUtc = 15) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  d.setUTCHours(hourUtc, 0, 0, 0);
  return d.toISOString();
};

async function registerAndLogin(label: string) {
  const email = `it-${label}-${randomUUID()}@example.invalid`;
  createdEmails.push(email);
  const password = 'correct-horse-battery';
  const reg = await request(app).post('/api/auth/register').send({ name: `IT ${label}`, email, password });
  expect(reg.status).toBe(201);
  const login = await request(app).post('/api/auth/login').send({ email, password });
  expect(login.status).toBe(200);
  return { id: reg.body.id as string, email, password, token: login.body.accessToken as string };
}
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

describe.skipIf(!enabled)('real PostgreSQL integration', () => {
  beforeAll(async () => {
    process.env.DATABASE_URL = TEST_DATABASE_URL;
    process.env.JWT_SECRET = 'integration-test-secret-with-more-than-32-chars';
    ({ prisma } = await import('../../src/prisma.js'));
    const { createApp } = await import('../../src/app.js');
    const { loginLimiter } = await import('../../src/modules/auth/auth.routes.js');
    resetLimiter = () => ['::1', '::ffff:127.0.0.1', '127.0.0.1', '::1/128', '::/56'].forEach((k) => loginLimiter.resetKey(k));
    app = createApp({ corsOrigins: ['http://localhost:5173'] });
    await prisma.$queryRaw`SELECT 1`;
  });

  beforeEach(() => resetLimiter());

  afterAll(async () => {
    if (!prisma) return;
    // Remove only what this suite created (children first; FKs are RESTRICT).
    const users = await prisma.user.findMany({ where: { email: { in: createdEmails } }, select: { id: true } });
    const ids = users.map((u) => u.id);
    await prisma.planItem.deleteMany({ where: { userId: { in: ids } } });
    await prisma.task.deleteMany({ where: { userId: { in: ids }, parentTaskId: { not: null } } });
    await prisma.task.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await prisma.$disconnect();
  });

  describe('API prefix', () => {
    it('serves /api and not /api/v1', async () => {
      expect((await request(app).get('/health')).status).toBe(200);
      expect((await request(app).get('/api/v1/tasks')).status).toBe(404);
      expect((await request(app).get('/api/tasks')).status).toBe(401);
    });
  });

  describe('authentication (BE-002)', () => {
    it('registers with Argon2id, defaults availability to 240, never returns the hash', async () => {
      const email = `it-reg-${randomUUID()}@example.invalid`;
      createdEmails.push(email);
      const res = await request(app).post('/api/auth/register').send({ name: 'Reg', email, password: 'password123' });
      expect(res.status).toBe(201);
      expect(res.body).not.toHaveProperty('passwordHash');
      const row = await prisma.user.findUniqueOrThrow({ where: { email } });
      expect(row.passwordHash.startsWith('$argon2id$')).toBe(true);
      expect(row.dailyAvailableMinutes).toBe(240);
      expect((await request(app).post('/api/auth/register').send({ name: 'Reg', email, password: 'password123' })).status).toBe(409);
    });

    it('logs in, rejects bad credentials, protects /me', async () => {
      const u = await registerAndLogin('login');
      expect((await request(app).post('/api/auth/login').send({ email: u.email, password: 'wrong-password' })).status).toBe(401);
      expect((await request(app).get('/api/auth/me')).status).toBe(401);
      expect((await request(app).get('/api/auth/me').set(auth('not.a.jwt'))).status).toBe(401);
      const me = await request(app).get('/api/auth/me').set(auth(u.token));
      expect(me.status).toBe(200);
      expect(me.body.user).toMatchObject({ id: u.id, email: u.email });
      expect(me.body.user).not.toHaveProperty('passwordHash');
    });
  });

  describe('availability (BE-006)', () => {
    it('reads, validates and persists daily availability for the authenticated user only', async () => {
      const u = await registerAndLogin('avail');
      expect((await request(app).get('/api/users/me/availability').set(auth(u.token))).body).toEqual({ dailyAvailableMinutes: 240 });
      for (const bad of [0, 1441, 1.5, '300']) {
        expect((await request(app).patch('/api/users/me/availability').set(auth(u.token)).send({ dailyAvailableMinutes: bad })).status).toBe(400);
      }
      const ok = await request(app).patch('/api/users/me/availability').set(auth(u.token)).send({ dailyAvailableMinutes: 300 });
      expect(ok.body).toEqual({ dailyAvailableMinutes: 300 });
      expect((await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).dailyAvailableMinutes).toBe(300);
      expect((await request(app).get('/api/users/me/availability')).status).toBe(401);
    });
  });

  describe('tasks (BE-003 on BE-001 schema)', () => {
    it('enforces the task rules end to end', async () => {
      const u = await registerAndLogin('tasks');
      const post = (body: object) => request(app).post('/api/tasks').set(auth(u.token)).send(body);

      expect((await post({ title: 'No deadline' })).status).toBe(400);
      const main = await post({ title: 'Main', deadline: inDays(5), priority: 'HIGH' });
      expect(main.status).toBe(201);
      expect(main.body).toMatchObject({ parentTaskId: null, estimatedMinutes: null, status: 'TODO' });

      expect((await post({ title: 'Sub no estimate', parentTaskId: main.body.id, deadline: inDays(4) })).status).toBe(400);
      expect((await post({ title: 'Sub too late', parentTaskId: main.body.id, deadline: inDays(6), estimatedMinutes: 30 })).status).toBe(409);
      const sub = await post({ title: 'Sub', parentTaskId: main.body.id, deadline: inDays(4), estimatedMinutes: 30 });
      expect(sub.status).toBe(201);
      expect((await post({ title: 'Sub-sub', parentTaskId: sub.body.id, deadline: inDays(3), estimatedMinutes: 10 })).status).toBe(409);

      const list = await request(app).get('/api/tasks').set(auth(u.token));
      expect(list.body).toHaveLength(1);
      expect(list.body[0].subtasks.map((s: { id: string }) => s.id)).toEqual([sub.body.id]);

      const patched = await request(app).patch(`/api/tasks/${sub.body.id}`).set(auth(u.token)).send({ status: 'IN_PROGRESS' });
      expect(patched.body.status).toBe('IN_PROGRESS');
      expect((await request(app).patch(`/api/tasks/${main.body.id}`).set(auth(u.token)).send({ deadline: inDays(3) })).status).toBe(409);
      expect((await request(app).patch(`/api/tasks/${sub.body.id}`).set(auth(u.token)).send({ parentTaskId: null })).status).toBe(400);

      const del = await request(app).delete(`/api/tasks/${main.body.id}`).set(auth(u.token));
      expect(del.status).toBe(409);
      expect(del.body.error).toMatchObject({ code: 'CONFLICT', message: 'Delete the subtasks before deleting this task' });
      expect(await prisma.task.count({ where: { userId: u.id } })).toBe(2);

      expect((await request(app).delete(`/api/tasks/${sub.body.id}`).set(auth(u.token))).status).toBe(204);
      expect((await request(app).delete(`/api/tasks/${main.body.id}`).set(auth(u.token))).status).toBe(204);
    });

    it('isolates users from each other', async () => {
      const a = await registerAndLogin('owner');
      const b = await registerAndLogin('intruder');
      const task = await request(app).post('/api/tasks').set(auth(a.token)).send({ title: 'Private', deadline: inDays(2), estimatedMinutes: 20 });
      for (const res of [
        await request(app).get(`/api/tasks/${task.body.id}`).set(auth(b.token)),
        await request(app).patch(`/api/tasks/${task.body.id}`).set(auth(b.token)).send({ title: 'Hacked' }),
        await request(app).delete(`/api/tasks/${task.body.id}`).set(auth(b.token)),
        await request(app).post('/api/tasks').set(auth(b.token)).send({ title: 'x', parentTaskId: task.body.id, deadline: inDays(1), estimatedMinutes: 5 }),
      ]) {
        expect(res.status).toBe(404);
      }
      expect((await request(app).get('/api/tasks').set(auth(b.token))).body).toEqual([]);
      expect((await request(app).post('/api/tasks').set(auth(b.token)).send({ title: 'x', deadline: inDays(1), userId: a.id })).status).toBe(400);
      expect((await prisma.task.findUniqueOrThrow({ where: { id: task.body.id } })).title).toBe('Private');
    });
  });

  describe('planner (BE-005 with the BE-004 engine)', () => {
    it('previews without writing, applies atomically, returns the current plan, and protects planned tasks', async () => {
      const u = await registerAndLogin('planner');
      const other = await registerAndLogin('planner-other');
      const post = (body: object) => request(app).post('/api/tasks').set(auth(u.token)).send(body);
      const main = await post({ title: 'Launch', deadline: inDays(6), priority: 'HIGH' });
      await post({ title: 'Write copy', parentTaskId: main.body.id, deadline: inDays(5), estimatedMinutes: 90 });
      await post({ title: 'Design', parentTaskId: main.body.id, deadline: inDays(5), estimatedMinutes: 60, priority: 'HIGH' });
      const solo = await post({ title: 'Report', deadline: inDays(3), estimatedMinutes: 45 });
      await post({ title: 'Done already', deadline: inDays(3), estimatedMinutes: 500, status: 'DONE' });
      await post({ title: 'Needs estimate', deadline: inDays(3) });

      expect((await request(app).post('/api/planner/preview').send({ timeZone: TZ })).status).toBe(401);
      expect((await request(app).post('/api/planner/preview').set(auth(u.token)).send({ timeZone: 'Mars/Base' })).status).toBe(400);

      const tasksBefore = await prisma.task.findMany({ where: { userId: u.id }, orderBy: { id: 'asc' } });
      const preview = await request(app).post('/api/planner/preview').set(auth(u.token)).send({ timeZone: TZ });
      expect(preview.status).toBe(200);
      expect(preview.body.schedule.summary.totalRequiredMinutes).toBe(90 + 60 + 45);
      expect(preview.body.schedule.excludedTasks.map((e: { reasons: { code: string }[] }) => e.reasons[0]!.code).sort()).toEqual([
        'PARENT_TASK_HAS_SUBTASKS',
        'TASK_COMPLETED',
      ]);
      expect(preview.body.tasksMissingEstimate.map((t: { title: string }) => t.title)).toEqual(['Needs estimate']);
      expect(preview.body.advice.aiGenerated).toBe(false);
      // Preview wrote nothing.
      expect(await prisma.planItem.count({ where: { userId: u.id } })).toBe(0);
      expect(await prisma.task.findMany({ where: { userId: u.id }, orderBy: { id: 'asc' } })).toEqual(tasksBefore);

      const proposalId = preview.body.proposal.id as string;
      // Proposal IDs are not login tokens.
      expect((await request(app).get('/api/auth/me').set(auth(proposalId))).status).toBe(401);
      // Explicit approval required; other users and modified proposals rejected.
      expect((await request(app).post('/api/planner/apply').set(auth(u.token)).send({ proposalId })).status).toBe(400);
      expect((await request(app).post('/api/planner/apply').set(auth(other.token)).send({ proposalId, confirm: true })).status).toBe(403);
      const echoed = preview.body.proposal.items.map((i: { taskId: string; plannedStart: string; plannedEnd: string }) => ({
        taskId: i.taskId,
        plannedStart: i.plannedStart,
        plannedEnd: i.plannedEnd,
      }));
      const shifted = echoed.map((i: { plannedEnd: string }, n: number) =>
        n === 0 ? { ...i, plannedEnd: new Date(Date.parse(i.plannedEnd) - 15 * 60_000).toISOString() } : i,
      );
      const modified = await request(app).post('/api/planner/apply').set(auth(u.token)).send({ proposalId, confirm: true, items: shifted });
      expect(modified.status).toBe(400);
      expect(modified.body.error.code).toBe('PROPOSAL_MODIFIED');
      expect(await prisma.planItem.count({ where: { userId: u.id } })).toBe(0);

      expect((await request(app).get('/api/planner/current').set(auth(u.token))).body).toEqual({
        planVersion: null,
        acceptedAt: null,
        dailyAvailableMinutes: 240,
        items: [],
      });

      const applied = await request(app).post('/api/planner/apply').set(auth(u.token)).send({ proposalId, confirm: true, items: echoed });
      expect(applied.status).toBe(201);
      expect(applied.body.planVersion).toBe(1);

      const stored = await prisma.planItem.findMany({ where: { userId: u.id }, orderBy: { plannedStart: 'asc' } });
      expect(stored).toHaveLength(echoed.length);
      expect(new Set(stored.map((s) => s.planVersion))).toEqual(new Set([1]));
      for (let i = 1; i < stored.length; i++) expect(stored[i]!.plannedStart >= stored[i - 1]!.plannedEnd).toBe(true);
      const perDay = new Map<string, number>();
      for (const s of stored) {
        const day = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(s.plannedStart);
        perDay.set(day, (perDay.get(day) ?? 0) + (s.plannedEnd.getTime() - s.plannedStart.getTime()) / 60_000);
      }
      for (const minutes of perDay.values()) expect(minutes).toBeLessThanOrEqual(240);
      // Deadlines untouched by apply.
      const after = await prisma.task.findMany({ where: { userId: u.id }, orderBy: { id: 'asc' } });
      expect(after.map((t) => [t.id, t.deadline.toISOString(), t.status])).toEqual(tasksBefore.map((t) => [t.id, t.deadline.toISOString(), t.status]));

      // Same proposal again is stale (a newer plan now exists).
      expect((await request(app).post('/api/planner/apply').set(auth(u.token)).send({ proposalId, confirm: true })).status).toBe(409);

      const current = await request(app).get('/api/planner/current').set(auth(u.token));
      expect(current.body.planVersion).toBe(1);
      expect(current.body.items.map((i: { id: string }) => i.id).sort()).toEqual(stored.map((s) => s.id).sort());
      expect((await request(app).get('/api/planner/current').set(auth(other.token))).body.planVersion).toBeNull();

      // A task referenced by the accepted plan cannot be deleted.
      const blocked = await request(app).delete(`/api/tasks/${solo.body.id}`).set(auth(u.token));
      expect(blocked.status).toBe(409);
      expect(blocked.body.error).toMatchObject({ code: 'CONFLICT', message: 'This task cannot be deleted because it is part of a plan' });

      // Stale after a task edit.
      const second = await request(app).post('/api/planner/preview').set(auth(u.token)).send({ timeZone: TZ });
      await request(app).patch(`/api/tasks/${solo.body.id}`).set(auth(u.token)).send({ estimatedMinutes: 50 });
      const stale = await request(app).post('/api/planner/apply').set(auth(u.token)).send({ proposalId: second.body.proposal.id, confirm: true });
      expect(stale.status).toBe(409);
      expect(stale.body.error.code).toBe('PROPOSAL_STALE');
      expect(await prisma.planItem.count({ where: { userId: u.id } })).toBe(stored.length);
    });

    it('allows only one of two concurrent applies to win (no partial or duplicate plan versions)', async () => {
      const u = await registerAndLogin('concurrent');
      await request(app).post('/api/tasks').set(auth(u.token)).send({ title: 'A', deadline: inDays(3), estimatedMinutes: 30 });
      const p1 = await request(app).post('/api/planner/preview').set(auth(u.token)).send({ timeZone: TZ });
      const p2 = await request(app).post('/api/planner/preview').set(auth(u.token)).send({ timeZone: 'Europe/London' });
      const results = await Promise.all([
        request(app).post('/api/planner/apply').set(auth(u.token)).send({ proposalId: p1.body.proposal.id, confirm: true }),
        request(app).post('/api/planner/apply').set(auth(u.token)).send({ proposalId: p2.body.proposal.id, confirm: true }),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
      const rows = await prisma.planItem.findMany({ where: { userId: u.id } });
      expect(new Set(rows.map((r) => r.planVersion))).toEqual(new Set([1]));
    });
  });

  describe('frontend API adapters against the real backend', () => {
    let server: Server;

    beforeAll(async () => {
      server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      vi.stubEnv('VITE_API_BASE_URL', `http://127.0.0.1:${(server.address() as AddressInfo).port}`);
      (globalThis as { window?: EventTarget }).window = new EventTarget();
    });

    afterAll(async () => {
      vi.unstubAllEnvs();
      await new Promise((resolve) => server.close(resolve));
    });

    it('runs the main user journey through the real frontend adapters', async () => {
      const { authApi } = await frontendModule<{ authApi: FrontendAuthApi }>('modules/auth/api.ts');
      const { tasksApi } = await frontendModule<{ tasksApi: FrontendTasksApi }>('modules/tasks/api.ts');
      const { plannerApi } = await frontendModule<{ plannerApi: FrontendPlannerApi }>('modules/planner/api.ts');
      const { setToken, ApiError } = await frontendModule<FrontendClient>('shared/api/client.ts');

      const email = `it-fe-${randomUUID()}@example.invalid`;
      createdEmails.push(email);
      const session = await authApi.register('Frontend User', email, 'password123');
      expect(session.accessToken).toBeTypeOf('string');
      setToken(session.accessToken);
      expect((await authApi.me()).email).toBe(email);

      const main = await tasksApi.create({ title: 'FE main', description: '', parentTaskId: null, deadline: inDays(4), estimatedMinutes: 60, priority: 'HIGH', status: 'TODO' });
      const sub = await tasksApi.create({ title: 'FE sub', description: 'details', parentTaskId: main.id, deadline: inDays(3), estimatedMinutes: 45, priority: 'MEDIUM', status: 'TODO' });
      // The UI sends the whole form (including parentTaskId) when editing.
      const edited = await tasksApi.update(sub.id, { title: 'FE sub edited', description: 'details', parentTaskId: main.id, deadline: inDays(3), estimatedMinutes: 40, priority: 'HIGH', status: 'IN_PROGRESS' });
      expect(edited).toMatchObject({ title: 'FE sub edited', status: 'IN_PROGRESS', parentTaskId: main.id });
      const all = await tasksApi.tasks();
      expect(all.map((t) => t.id).sort()).toEqual([main.id, sub.id].sort());
      expect((await tasksApi.task(main.id)).title).toBe('FE main');

      expect(await plannerApi.availability()).toBe(240);
      expect(await plannerApi.current()).toBeNull();
      const plan = await plannerApi.preview(180);
      expect(await plannerApi.availability()).toBe(180);
      expect(plan.availableDailyMinutes).toBe(180);
      expect(plan.items.every((i) => i.taskId === sub.id)).toBe(true); // parent with subtask not double-counted
      expect(plan.explanation).toContain('no AI model connected');
      const accepted = await plannerApi.apply(plan.id);
      expect(accepted.items.map((i) => [i.start, i.end])).toEqual(plan.items.map((i) => [i.start, i.end]));
      expect((await plannerApi.current())?.items.length).toBe(plan.items.length);

      const failure = await tasksApi.remove(main.id).catch((e: unknown) => e);
      expect(failure).toBeInstanceOf(ApiError);
      expect((failure as { status: number }).status).toBe(409);
      expect((failure as Error).message).toBe('Delete the subtasks before deleting this task');
      setToken(null);
    });
  });
});
