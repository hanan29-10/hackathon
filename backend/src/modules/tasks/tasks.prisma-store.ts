import { AppError, NotFoundError } from '../../shared/errors.js';
import type { NewTask, Task, TaskChanges, TaskRepository, TaskStore } from './tasks.types.js';

/*
 * Prisma implementation of TaskStore for the Task and PlanItem models in
 * feature/database (commit eeea10f).
 *
 * The Prisma Client on main does not have these models yet. This file therefore
 * describes only the client methods it needs instead of importing generated
 * types. A client that has both models can be passed in without a type cast.
 */

type NewestFirst = [{ createdAt: 'desc' }, { id: 'desc' }];

export interface TaskDatabase {
  task: {
    findMany(args: {
      where: { userId: string; parentTaskId?: string };
      orderBy: NewestFirst;
    }): Promise<Task[]>;
    findFirst(args: { where: { id: string; userId: string } }): Promise<Task | null>;
    create(args: { data: NewTask }): Promise<Task>;
    update(args: {
      where: { id_userId: { id: string; userId: string } };
      data: TaskChanges;
    }): Promise<Task>;
    deleteMany(args: { where: { id: string; userId: string } }): Promise<{ count: number }>;
  };
  planItem: {
    findFirst(args: { where: { taskId: string; userId: string } }): Promise<{ id: string } | null>;
  };
}

export interface TaskPrismaClient extends TaskDatabase {
  $transaction<T>(
    work: (tx: TaskDatabase) => Promise<T>,
    options: { isolationLevel: 'Serializable' },
  ): Promise<T>;
}

export const MAX_TRANSACTION_ATTEMPTS = 3;

const RECORD_NOT_FOUND = 'P2025';
const FOREIGN_KEY_VIOLATION = 'P2003';
const TRANSACTION_CONFLICT = 'P2034';

function hasCode(error: unknown, code: string): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
}

function isTransactionConflict(error: unknown): boolean {
  if (hasCode(error, TRANSACTION_CONFLICT)) return true;
  // With a Prisma 7 driver adapter, a conflict during COMMIT may not be converted to P2034.
  if (!(error instanceof Error) || error.name !== 'DriverAdapterError') return false;
  const { cause } = error;
  return (
    typeof cause === 'object' &&
    cause !== null &&
    'kind' in cause &&
    cause.kind === 'TransactionWriteConflict'
  );
}

/** Returns a new array each time because Prisma arguments must be mutable. */
function newestFirst(): NewestFirst {
  return [{ createdAt: 'desc' }, { id: 'desc' }];
}

/** Models are read only when a method runs, so creating a store never touches the database. */
function createRepository(db: TaskDatabase): TaskRepository {
  return {
    async findAll(userId) {
      return db.task.findMany({ where: { userId }, orderBy: newestFirst() });
    },

    async findById(userId, taskId) {
      return db.task.findFirst({ where: { id: taskId, userId } });
    },

    async findSubtasks(userId, parentTaskId) {
      return db.task.findMany({ where: { userId, parentTaskId }, orderBy: newestFirst() });
    },

    async hasPlanItems(userId, taskId) {
      return (await db.planItem.findFirst({ where: { taskId, userId } })) !== null;
    },

    async create(task) {
      try {
        return await db.task.create({ data: task });
      } catch (error) {
        if (!hasCode(error, FOREIGN_KEY_VIOLATION)) throw error;
        // Another request deleted the parent after the service found it.
        if (task.parentTaskId !== null) throw new NotFoundError('Parent task not found');
        // The token is valid, but its user no longer exists. GET /auth/me does the same.
        throw new AppError(401, 'UNAUTHORIZED', 'Authentication is required');
      }
    },

    async update(userId, taskId, changes) {
      try {
        return await db.task.update({
          where: { id_userId: { id: taskId, userId } },
          data: changes,
        });
      } catch (error) {
        if (hasCode(error, RECORD_NOT_FOUND)) return null;
        throw error;
      }
    },

    async delete(userId, taskId) {
      try {
        const { count } = await db.task.deleteMany({ where: { id: taskId, userId } });
        return count > 0;
      } catch (error) {
        // Another request added a subtask or plan item after the service checked.
        if (hasCode(error, FOREIGN_KEY_VIOLATION)) {
          throw new AppError(
            409,
            'CONFLICT',
            'This task cannot be deleted because other records use it',
          );
        }
        throw error;
      }
    },
  };
}

export function createPrismaTaskStore(prisma: TaskPrismaClient): TaskStore {
  return {
    ...createRepository(prisma),

    async transaction<T>(work: (tasks: TaskRepository) => Promise<T>): Promise<T> {
      for (let attempt = 1; attempt <= MAX_TRANSACTION_ATTEMPTS; attempt += 1) {
        try {
          return await prisma.$transaction((tx) => work(createRepository(tx)), {
            isolationLevel: 'Serializable',
          });
        } catch (error) {
          if (!isTransactionConflict(error)) throw error;
        }
      }
      throw new AppError(
        409,
        'CONFLICT',
        'Another request changed related data at the same time. Please try again',
      );
    },
  };
}
