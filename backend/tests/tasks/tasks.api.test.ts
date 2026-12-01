import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Auth imports the shared client. These tests must never connect to a database.
vi.mock('../../src/prisma.js', () => ({ prisma: {} }));

import { createApp } from '../../src/app.js';
import { createTasksRouteModule } from '../../src/modules/tasks/tasks.routes.js';
import { API_PREFIX } from '../../src/routes/route-module.js';
import { createFakeTaskStore } from './helpers.js';

// Real routes, validation, service, error handler and JWT middleware. Only storage is fake.
const TASKS = `${API_PREFIX}/tasks`;
const SECRET = 'a-long-test-secret-with-at-least-32-characters';
const DEADLINE = '2026-12-10T18:00:00.000Z';
const LATER = '2026-12-11T18:00:00.000Z';
const EARLIER = '2026-12-09T18:00:00.000Z';

let fake: ReturnType<typeof createFakeTaskStore>;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  process.env.JWT_SECRET = SECRET;
  fake = createFakeTaskStore();
  app = createApp({ routeModules: [createTasksRouteModule(fake.store)] });
});

type Method = 'get' | 'post' | 'patch' | 'delete';

function call(method: Method, path = '', userId = 'user-a') {
  const token = jwt.sign({}, SECRET, { subject: userId, expiresIn: 60 });
  return request(app)[method](`${TASKS}${path}`).set('Authorization', `Bearer ${token}`);
}

function expectError(res: request.Response, status: number, code: string) {
  expect(res.status).toBe(status);
  expect(res.body.error).toMatchObject({ code, message: expect.any(String) });
}

const addSubtask = (parentTaskId: string, deadline = DEADLINE) =>
  fake.addTask({ parentTaskId, estimatedMinutes: 30, deadline: new Date(deadline) });

describe('authentication', () => {
  const endpoints: [Method, string][] = [
    ['get', ''],
    ['post', ''],
    ['get', '/task-1'],
    ['patch', '/task-1'],
    ['delete', '/task-1'],
  ];

  it.each(endpoints)('%s %s rejects a missing or invalid token', async (method, path) => {
    fake.addTask();
    expectError(await request(app)[method](`${TASKS}${path}`), 401, 'UNAUTHORIZED');
    const invalid = await request(app)
      [method](`${TASKS}${path}`)
      .set('Authorization', 'Bearer invalid');
    expectError(invalid, 401, 'UNAUTHORIZED');
    expect(fake.tasks).toHaveLength(1);
  });

  it('rejects an expired token', async () => {
    const token = jwt.sign({}, SECRET, { subject: 'user-a', expiresIn: -1 });
    const res = await request(app).get(TASKS).set('Authorization', `Bearer ${token}`);
    expectError(res, 401, 'UNAUTHORIZED');
  });
});

describe('ownership', () => {
  it('lists only the authenticated user tasks', async () => {
    const own = fake.addTask();
    fake.addTask({ userId: 'user-b' });
    const res = await call('get');
    expect(res.body.map((task: { id: string }) => task.id)).toEqual([own.id]);
  });

  it.each(['get', 'patch', 'delete'] as const)(
    '%s treats another user task as missing',
    async (method) => {
      const task = fake.addTask({ userId: 'user-b', title: 'Private' });
      const res = await call(method, `/${task.id}`).send(
        method === 'patch' ? { title: 'Changed' } : undefined,
      );
      expectError(res, 404, 'NOT_FOUND');
      expect(fake.tasks).toEqual([expect.objectContaining({ id: task.id, title: 'Private' })]);
    },
  );

  it('does not allow a subtask under another user task', async () => {
    const parent = fake.addTask({ userId: 'user-b' });
    const res = await call('post').send({
      title: 'Subtask',
      parentTaskId: parent.id,
      deadline: DEADLINE,
      estimatedMinutes: 30,
    });
    expectError(res, 404, 'NOT_FOUND');
    expect(fake.tasks).toHaveLength(1);
  });

  it('rejects userId in the body or query', async () => {
    const task = fake.addTask();
    const body = { title: 'Task', deadline: DEADLINE, userId: 'user-b' };
    expectError(await call('post').send(body), 400, 'VALIDATION_ERROR');
    expectError(
      await call('patch', `/${task.id}`).send({ title: 'New', userId: 'user-b' }),
      400,
      'VALIDATION_ERROR',
    );
    expectError(await call('get', '?userId=user-b'), 400, 'VALIDATION_ERROR');
  });
});

describe('main task and subtask CRUD', () => {
  it('creates a main task for the token user with database defaults', async () => {
    const res = await call('post').send({ title: ' Main ', deadline: DEADLINE });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: 'task-1',
      userId: 'user-a',
      parentTaskId: null,
      title: 'Main',
      description: null,
      deadline: DEADLINE,
      estimatedMinutes: null,
      priority: 'MEDIUM',
      status: 'TODO',
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });
  });

  it('creates, reads, updates and deletes a subtask', async () => {
    const parent = fake.addTask();
    const created = await call('post').send({
      title: 'Subtask',
      parentTaskId: parent.id,
      deadline: DEADLINE, // Equal to the parent deadline, which is allowed.
      estimatedMinutes: 30,
    });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ parentTaskId: parent.id, estimatedMinutes: 30 });

    const path = `/${created.body.id}`;
    const read = await call('get', path);
    expect(read.status).toBe(200);
    expect(read.body).toMatchObject({ id: created.body.id, subtasks: [] });

    const updated = await call('patch', path).send({ title: 'New', estimatedMinutes: 45 });
    expect(updated.status).toBe(200);
    expect(updated.body).toMatchObject({ title: 'New', estimatedMinutes: 45 });

    const deleted = await call('delete', path);
    expect(deleted.status).toBe(204);
    expect(deleted.text).toBe('');
    expect(fake.tasks.map((task) => task.id)).toEqual([parent.id]);
  });

  it('returns a main task with its subtasks from both GET endpoints', async () => {
    const parent = fake.addTask();
    const subtask = addSubtask(parent.id);
    const one = await call('get', `/${parent.id}`);
    expect(one.body.subtasks).toEqual([expect.objectContaining({ id: subtask.id })]);
    const list = await call('get');
    expect(list.status).toBe(200);
    expect(list.body).toEqual([one.body]);
  });

  it('updates and deletes a main task, clearing only its description', async () => {
    const task = fake.addTask({ title: 'Keep', description: 'Remove' });
    const updated = await call('patch', `/${task.id}`).send({ description: null });
    expect(updated.body).toMatchObject({ title: 'Keep', description: null });
    expect((await call('delete', `/${task.id}`)).status).toBe(204);
    expectError(await call('get', `/${task.id}`), 404, 'NOT_FOUND');
  });

  it('changes a parent status without changing its subtasks', async () => {
    const parent = fake.addTask();
    const subtask = addSubtask(parent.id);
    const res = await call('patch', `/${parent.id}`).send({ status: 'DONE' });
    expect(res.body.status).toBe('DONE');
    expect(subtask.status).toBe('TODO');
  });

  it.each(['get', 'patch', 'delete'] as const)('%s returns 404 for a missing task', async (method) => {
    const res = await call(method, '/missing').send(
      method === 'patch' ? { status: 'DONE' } : undefined,
    );
    expectError(res, 404, 'NOT_FOUND');
  });
});

describe('hierarchy and deadline rules', () => {
  const subtaskBody = (parentTaskId: string, deadline = DEADLINE) => ({
    title: 'Subtask',
    parentTaskId,
    deadline,
    estimatedMinutes: 30,
  });

  it('rejects a missing parent', async () => {
    expectError(await call('post').send(subtaskBody('missing')), 404, 'NOT_FOUND');
  });

  it('rejects a second nesting level', async () => {
    const subtask = addSubtask(fake.addTask().id);
    expectError(await call('post').send(subtaskBody(subtask.id)), 409, 'CONFLICT');
    expect(fake.tasks).toHaveLength(2);
  });

  it('rejects a new subtask that is due after its parent', async () => {
    const parent = fake.addTask();
    expectError(await call('post').send(subtaskBody(parent.id, LATER)), 409, 'CONFLICT');
    expect(fake.tasks).toHaveLength(1);
  });

  it('compares deadlines as instants, not as text', async () => {
    const parent = fake.addTask();
    // Same instant as the parent deadline, written with a different offset.
    const equal = await call('post').send(subtaskBody(parent.id, '2026-12-10T21:00:00+03:00'));
    expect(equal.status).toBe(201);
    const later = await call('post').send(subtaskBody(parent.id, '2026-12-10T17:30:00-01:00'));
    expectError(later, 409, 'CONFLICT');
  });

  it('checks the parent deadline when a subtask deadline changes', async () => {
    const subtask = addSubtask(fake.addTask().id);
    const path = `/${subtask.id}`;
    expectError(await call('patch', path).send({ deadline: LATER }), 409, 'CONFLICT');
    expect(subtask.deadline.toISOString()).toBe(DEADLINE);
    expect((await call('patch', path).send({ deadline: EARLIER })).status).toBe(200);
  });

  it('rejects a parent deadline before any subtask deadline', async () => {
    const parent = fake.addTask({ deadline: new Date(LATER) });
    addSubtask(parent.id, EARLIER);
    const latest = addSubtask(parent.id, DEADLINE);
    const path = `/${parent.id}`;
    expectError(await call('patch', path).send({ deadline: EARLIER }), 409, 'CONFLICT');
    expect(parent.deadline.toISOString()).toBe(LATER);
    expect(latest.deadline.toISOString()).toBe(DEADLINE);
    expect((await call('patch', path).send({ deadline: DEADLINE })).status).toBe(200);
  });

  it('rejects moving, promoting or demoting a task', async () => {
    const parent = fake.addTask();
    const other = fake.addTask();
    const subtask = addSubtask(parent.id);
    for (const [id, parentTaskId] of [
      [subtask.id, other.id],
      [subtask.id, null],
      [other.id, parent.id],
    ]) {
      const res = await call('patch', `/${id}`).send({ title: 'Changed', parentTaskId });
      expectError(res, 400, 'VALIDATION_ERROR');
    }
    expect(fake.tasks.every((task) => task.title === 'Task')).toBe(true);
    expect(subtask.parentTaskId).toBe(parent.id);
    expect(other.parentTaskId).toBeNull();
  });

  // The frontend edit form always sends the current parentTaskId.
  it('accepts an unchanged parentTaskId', async () => {
    const parent = fake.addTask();
    const subtask = addSubtask(parent.id);
    for (const task of [parent, subtask]) {
      const res = await call('patch', `/${task.id}`).send({
        title: 'Changed',
        parentTaskId: task.parentTaskId,
      });
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ title: 'Changed', parentTaskId: task.parentTaskId });
    }
  });
});

describe('filtering', () => {
  beforeEach(() => {
    const first = fake.addTask({ title: 'First', status: 'TODO', priority: 'HIGH' });
    fake.addTask({ title: 'First child', parentTaskId: first.id, status: 'DONE', priority: 'LOW' });
    fake.addTask({ title: 'First sibling', parentTaskId: first.id });
    fake.addTask({ title: 'Second', status: 'DONE', priority: 'HIGH' });
  });

  it.each([
    ['', ['First', 'Second']],
    ['?status=DONE', ['First', 'Second']],
    ['?priority=LOW', ['First']],
    // First has a DONE child and is HIGH, but no single First task is both.
    ['?status=DONE&priority=HIGH', ['Second']],
    ['?status=IN_PROGRESS', []],
  ])('GET %s', async (query, titles) => {
    const res = await call('get', query);
    expect(res.status).toBe(200);
    expect(res.body.map((task: { title: string }) => task.title)).toEqual(titles);
  });

  it('keeps every subtask when only one matches', async () => {
    const res = await call('get', '?priority=LOW');
    expect(res.body[0].subtasks).toHaveLength(2);
  });

  it.each(['?status=done', '?priority=URGENT', '?page=1', '?status=TODO&status=DONE'])(
    'rejects an invalid query: %s',
    async (query) => {
      expectError(await call('get', query), 400, 'VALIDATION_ERROR');
    },
  );
});

describe('safe deletion', () => {
  it('rejects a parent with subtasks and keeps every task', async () => {
    const parent = fake.addTask();
    const subtask = addSubtask(parent.id);
    expectError(await call('delete', `/${parent.id}`), 409, 'CONFLICT');
    expect(fake.tasks).toEqual([parent, subtask]);
    expect(subtask.parentTaskId).toBe(parent.id);
  });

  it('rejects main tasks and subtasks that have plan items', async () => {
    const main = fake.addTask();
    const subtask = addSubtask(fake.addTask().id);
    for (const task of [main, subtask]) {
      fake.addPlanItem(task.id);
      expectError(await call('delete', `/${task.id}`), 409, 'CONFLICT');
    }
    expect(fake.tasks).toHaveLength(3);
  });

  it('keeps the parent and siblings when a subtask is deleted', async () => {
    const parent = fake.addTask();
    const subtask = addSubtask(parent.id);
    const sibling = addSubtask(parent.id);
    expect((await call('delete', `/${subtask.id}`)).status).toBe(204);
    expect(fake.tasks).toEqual([parent, sibling]);
  });
});

describe('error responses', () => {
  it('rejects a missing body, malformed JSON and an empty update', async () => {
    const task = fake.addTask();
    expectError(await call('post'), 400, 'VALIDATION_ERROR');
    const malformed = await call('post').set('Content-Type', 'application/json').send('{"title":');
    expectError(malformed, 400, 'INVALID_JSON');
    expectError(await call('patch', `/${task.id}`).send({}), 400, 'VALIDATION_ERROR');
    expectError(await call('get', '/%00'), 400, 'VALIDATION_ERROR');
  });

  it('hides unexpected storage errors', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(fake.store, 'findAll').mockRejectedValue(new Error('private database detail'));
    const res = await call('get');
    expectError(res, 500, 'INTERNAL_ERROR');
    expect(JSON.stringify(res.body)).not.toContain('private');
    spy.mockRestore();
  });
});
