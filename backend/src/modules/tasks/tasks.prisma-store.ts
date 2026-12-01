/**
 * Prisma implementation of the BE-003 `TaskStore` contract (integration layer).
 *
 * The service and schemas from BE-003 are reused unchanged in behaviour; this
 * file only adapts them to Baya's BE-001 Prisma schema:
 * - every query is scoped by `userId` (ownership is enforced at the query level);
 * - `Task.deadline` is NOT NULL in the database, so creating a task without a
 *   deadline is rejected with 400 instead of failing inside the database;
 * - a task referenced by accepted PlanItems cannot be deleted (FK RESTRICT);
 *   this is reported as 409 instead of a database error.
 */
import { AppError, ValidationError } from '../../shared/errors.js';
import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import type { NewTask, Task, TaskChanges, TaskRepository, TaskStore } from './tasks.types.js';

type Db = PrismaClient | Prisma.TransactionClient;

const taskSelect = {
  id: true,
  userId: true,
  parentTaskId: true,
  title: true,
  description: true,
  deadline: true,
  estimatedMinutes: true,
  priority: true,
  status: true,
  createdAt: true,
  updatedAt: true,
} as const;

/** Stable ordering so list responses are deterministic. */
const taskOrder = [{ deadline: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }] as const;

function changesToData(changes: TaskChanges) {
  return {
    ...(changes.title !== undefined && { title: changes.title }),
    ...(changes.description !== undefined && { description: changes.description }),
    ...(changes.deadline !== undefined && { deadline: changes.deadline }),
    ...(changes.estimatedMinutes !== undefined && { estimatedMinutes: changes.estimatedMinutes }),
    ...(changes.priority !== undefined && { priority: changes.priority }),
    ...(changes.status !== undefined && { status: changes.status }),
  };
}

function repository(db: Db): TaskRepository {
  return {
    findAll(userId) {
      return db.task.findMany({ where: { userId }, select: taskSelect, orderBy: [...taskOrder] }) as Promise<Task[]>;
    },

    findById(userId, taskId) {
      return db.task.findFirst({ where: { id: taskId, userId }, select: taskSelect }) as Promise<Task | null>;
    },

    findSubtasks(userId, parentTaskId) {
      return db.task.findMany({
        where: { userId, parentTaskId },
        select: taskSelect,
        orderBy: [...taskOrder],
      }) as Promise<Task[]>;
    },

    async create(task: NewTask) {
      if (task.deadline === undefined) {
        throw new ValidationError('Request validation failed', [
          { path: 'deadline', message: 'deadline is required' },
        ]);
      }
      return (await db.task.create({
        data: {
          ...changesToData(task),
          title: task.title,
          deadline: task.deadline,
          userId: task.userId,
          parentTaskId: task.parentTaskId,
        },
        select: taskSelect,
      })) as Task;
    },

    async update(userId, taskId, changes) {
      const result = await db.task.updateMany({ where: { id: taskId, userId }, data: changesToData(changes) });
      if (result.count === 0) return null;
      return (await db.task.findFirst({ where: { id: taskId, userId }, select: taskSelect })) as Task | null;
    },

    async delete(userId, taskId) {
      const planned = await db.planItem.count({ where: { taskId, userId } });
      if (planned > 0) {
        throw new AppError(
          409,
          'TASK_IN_ACCEPTED_PLAN',
          'This task is part of an accepted plan and cannot be deleted. Mark it as done instead.',
        );
      }
      const result = await db.task.deleteMany({ where: { id: taskId, userId } });
      return result.count > 0;
    },
  };
}

export function createPrismaTaskStore(prisma: PrismaClient): TaskStore {
  return {
    ...repository(prisma),
    transaction(work) {
      return prisma.$transaction((tx) => work(repository(tx)), { timeout: 15_000 });
    },
  };
}
