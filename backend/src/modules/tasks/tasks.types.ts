import type { z } from 'zod';
import type { taskPrioritySchema, taskStatusSchema } from './tasks.schema.js';

export type TaskStatus = z.infer<typeof taskStatusSchema>;
export type TaskPriority = z.infer<typeof taskPrioritySchema>;

/**
 * Task fields from the BE-003 contract. This is not a Prisma model.
 * PENDING: ID type and nullability must be checked against the Prisma schema.
 */
export interface Task {
  id: string;
  userId: string;
  parentTaskId: string | null;
  title: string;
  description: string | null;
  deadline: Date | null;
  estimatedMinutes: number | null;
  priority: TaskPriority;
  status: TaskStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface TaskWithSubtasks extends Task {
  subtasks: Task[];
}

/** Fields to change. An undefined field keeps its stored value. */
export interface TaskChanges {
  title?: string;
  description?: string;
  deadline?: Date;
  estimatedMinutes?: number;
  priority?: TaskPriority;
  status?: TaskStatus;
}

/** PENDING: the team must decide which optional fields are required or have defaults. */
export interface NewTask extends TaskChanges {
  userId: string;
  parentTaskId: string | null;
  title: string;
}

/**
 * Database operations the service needs. The real implementation will be added
 * once the Prisma schema is available.
 *
 * Every method that receives a userId must only read or write that user's tasks.
 */
export interface TaskRepository {
  findAll(userId: string): Promise<Task[]>;
  findById(userId: string, taskId: string): Promise<Task | null>;
  findSubtasks(userId: string, parentTaskId: string): Promise<Task[]>;
  create(task: NewTask): Promise<Task>;
  /** Returns null if the user has no such task. */
  update(userId: string, taskId: string, changes: TaskChanges): Promise<Task | null>;
  /**
   * Deletes only this task. It must fail rather than delete or detach subtasks.
   * Returns false if the user has no such task.
   */
  delete(userId: string, taskId: string): Promise<boolean>;
}

export interface TaskStore extends TaskRepository {
  /**
   * Runs all of the work in one database transaction and rolls back on error.
   * The work may be retried, so it must have no side effects outside the repository.
   * PENDING (D11): how to stop concurrent requests from breaking the task rules.
   */
  transaction<T>(work: (tasks: TaskRepository) => Promise<T>): Promise<T>;
}
