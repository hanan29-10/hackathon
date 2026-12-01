import type { z } from 'zod';
import type { taskPrioritySchema, taskStatusSchema } from './tasks.schema.js';

export type TaskStatus = z.infer<typeof taskStatusSchema>;
export type TaskPriority = z.infer<typeof taskPrioritySchema>;

/** Matches the Task model in feature/database (commit eeea10f). */
export interface Task {
  id: string;
  userId: string;
  parentTaskId: string | null;
  title: string;
  description: string | null;
  deadline: Date;
  /** Required by the API for subtasks. May be null for main tasks. */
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
  description?: string | null;
  deadline?: Date;
  estimatedMinutes?: number;
  priority?: TaskPriority;
  status?: TaskStatus;
}

/** When priority or status is undefined, the database default is used. */
export interface NewTask extends TaskChanges {
  userId: string;
  parentTaskId: string | null;
  title: string;
  deadline: Date;
}

/**
 * Database operations the service needs. Every method that receives a userId
 * must only read or write that user's records.
 */
export interface TaskRepository {
  /** Newest first. */
  findAll(userId: string): Promise<Task[]>;
  findById(userId: string, taskId: string): Promise<Task | null>;
  /** Newest first. */
  findSubtasks(userId: string, parentTaskId: string): Promise<Task[]>;
  hasPlanItems(userId: string, taskId: string): Promise<boolean>;
  create(task: NewTask): Promise<Task>;
  /** Returns null if the user has no such task. */
  update(userId: string, taskId: string, changes: TaskChanges): Promise<Task | null>;
  /**
   * Deletes only this task. It must fail rather than delete or detach related
   * records. Returns false if the user has no such task.
   */
  delete(userId: string, taskId: string): Promise<boolean>;
}

export interface TaskStore extends TaskRepository {
  /**
   * Runs all of the work in one Serializable transaction and rolls back on error.
   * The work is retried after a conflict, so it must have no side effects outside
   * the repository.
   */
  transaction<T>(work: (tasks: TaskRepository) => Promise<T>): Promise<T>;
}
