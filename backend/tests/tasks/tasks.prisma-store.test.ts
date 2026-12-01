import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createPrismaTaskStore,
  MAX_TRANSACTION_ATTEMPTS,
  type TaskPrismaClient,
} from '../../src/modules/tasks/tasks.prisma-store.js';
import type { NewTask } from '../../src/modules/tasks/tasks.types.js';

// A mocked Prisma client. These are not PostgreSQL integration tests.
const task = {
  findMany: vi.fn(),
  findFirst: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  deleteMany: vi.fn(),
};
const planItem = { findFirst: vi.fn() };
const transactionOptions = vi.fn();
const commit = vi.fn();

const client: TaskPrismaClient = {
  task,
  planItem,
  async $transaction(work, options) {
    transactionOptions(options);
    const result = await work({ task, planItem });
    await commit();
    return result;
  },
};
const store = createPrismaTaskStore(client);

const prismaError = (code: string) => Object.assign(new Error(code), { code });
const commitConflict = () =>
  Object.assign(new Error('conflict'), {
    name: 'DriverAdapterError',
    cause: { kind: 'TransactionWriteConflict' },
  });
const newTask: NewTask = {
  userId: 'user-a',
  parentTaskId: null,
  title: 'Task',
  deadline: new Date('2026-12-10T18:00:00Z'),
};

beforeEach(() => {
  vi.resetAllMocks();
});

describe('owner filters', () => {
  const orderBy = [{ createdAt: 'desc' }, { id: 'desc' }];

  it('limits every read to the user', async () => {
    task.findMany.mockResolvedValue([]);
    task.findFirst.mockResolvedValue(null);
    planItem.findFirst.mockResolvedValueOnce({ id: 'plan-1' }).mockResolvedValueOnce(null);

    await store.findAll('user-a');
    expect(task.findMany).toHaveBeenLastCalledWith({ where: { userId: 'user-a' }, orderBy });
    await store.findSubtasks('user-a', 'parent');
    expect(task.findMany).toHaveBeenLastCalledWith({
      where: { userId: 'user-a', parentTaskId: 'parent' },
      orderBy,
    });
    expect(await store.findById('user-a', 'task-1')).toBeNull();
    expect(task.findFirst).toHaveBeenCalledWith({ where: { id: 'task-1', userId: 'user-a' } });
    expect(await store.hasPlanItems('user-a', 'task-1')).toBe(true);
    expect(await store.hasPlanItems('user-a', 'task-1')).toBe(false);
    expect(planItem.findFirst).toHaveBeenCalledWith({
      where: { taskId: 'task-1', userId: 'user-a' },
    });
  });

  it('limits updates and deletes to the user', async () => {
    task.update.mockResolvedValue({});
    task.deleteMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    await store.update('user-a', 'task-1', { status: 'DONE' });
    expect(task.update).toHaveBeenCalledWith({
      where: { id_userId: { id: 'task-1', userId: 'user-a' } },
      data: { status: 'DONE' },
    });
    expect(await store.delete('user-a', 'task-1')).toBe(true);
    expect(await store.delete('user-a', 'task-1')).toBe(false);
    expect(task.deleteMany).toHaveBeenCalledWith({ where: { id: 'task-1', userId: 'user-a' } });
  });
});

describe('Prisma errors', () => {
  it('returns null when the task to update is missing', async () => {
    task.update.mockRejectedValue(prismaError('P2025'));
    expect(await store.update('user-a', 'task-1', { status: 'DONE' })).toBeNull();
  });

  it('maps foreign key errors', async () => {
    task.create.mockRejectedValue(prismaError('P2003'));
    task.deleteMany.mockRejectedValue(prismaError('P2003'));
    await expect(store.create({ ...newTask, parentTaskId: 'parent' })).rejects.toMatchObject({
      statusCode: 404,
    });
    await expect(store.create(newTask)).rejects.toMatchObject({ statusCode: 401 });
    await expect(store.delete('user-a', 'task-1')).rejects.toMatchObject({
      statusCode: 409,
      code: 'CONFLICT',
    });
  });

  it('does not hide unexpected errors', async () => {
    const error = prismaError('P1001');
    task.create.mockRejectedValue(error);
    task.update.mockRejectedValue(error);
    task.deleteMany.mockRejectedValue(error);
    await expect(store.create(newTask)).rejects.toBe(error);
    await expect(store.update('user-a', 'task-1', {})).rejects.toBe(error);
    await expect(store.delete('user-a', 'task-1')).rejects.toBe(error);
  });
});

describe('transactions', () => {
  it.each([
    ['P2034', () => prismaError('P2034')],
    ['a driver adapter commit conflict', commitConflict],
  ])('retries all of the work after %s', async (_name, makeError) => {
    commit.mockRejectedValueOnce(makeError());
    const work = vi.fn().mockResolvedValue('done');
    await expect(store.transaction(work)).resolves.toBe('done');
    expect(work).toHaveBeenCalledTimes(2);
    expect(transactionOptions).toHaveBeenCalledTimes(2);
    expect(transactionOptions).toHaveBeenLastCalledWith({ isolationLevel: 'Serializable' });
  });

  it('retries a conflict raised by a query', async () => {
    task.create.mockRejectedValueOnce(prismaError('P2034')).mockResolvedValueOnce({ id: 'new' });
    await expect(store.transaction((tasks) => tasks.create(newTask))).resolves.toEqual({
      id: 'new',
    });
  });

  it('returns 409 after the last attempt', async () => {
    commit.mockImplementation(async () => {
      throw prismaError('P2034');
    });
    const work = vi.fn().mockResolvedValue('done');
    await expect(store.transaction(work)).rejects.toMatchObject({
      statusCode: 409,
      code: 'CONFLICT',
    });
    expect(work).toHaveBeenCalledTimes(MAX_TRANSACTION_ATTEMPTS);
  });

  it('does not retry other errors', async () => {
    const error = new Error('failed');
    const work = vi.fn().mockRejectedValue(error);
    await expect(store.transaction(work)).rejects.toBe(error);
    expect(work).toHaveBeenCalledTimes(1);
  });
});
