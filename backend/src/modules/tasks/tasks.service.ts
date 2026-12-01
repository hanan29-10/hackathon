import { AppError, NotFoundError } from '../../shared/errors.js';
import type { CreateTaskInput, ListTasksQuery, UpdateTaskInput } from './tasks.schema.js';
import type {
  Task,
  TaskChanges,
  TaskRepository,
  TaskStore,
  TaskWithSubtasks,
} from './tasks.types.js';

/*
 * PENDING TEAM DECISIONS. The current behavior below is provisional:
 * - D1: deleting a task that has subtasks is rejected with 409 (nothing is deleted).
 * - D2: a parent deadline earlier than a subtask deadline is rejected, not adjusted.
 * - D4/D5: list structure and filtering, see listTasks and matchesFilters.
 * - D6: parent and subtask statuses are independent.
 * - D9: 404 for missing or unowned tasks, 409 for rule conflicts.
 * - If a parent has no deadline, its subtasks' deadlines are not limited.
 */

function ruleConflict(message: string): AppError {
  return new AppError(409, 'CONFLICT', message);
}

/** Unowned and missing tasks give the same error, so a task's existence is not revealed. */
async function findOwnedTask(
  tasks: TaskRepository,
  userId: string,
  taskId: string,
  notFoundMessage = 'Task not found',
): Promise<Task> {
  const task = await tasks.findById(userId, taskId);
  // The repository already filters by owner. This check is a second safeguard.
  if (task === null || task.userId !== userId) throw new NotFoundError(notFoundMessage);
  return task;
}

/** Equal deadlines are allowed. */
function assertDeadlineWithinParent(
  subtaskDeadline: Date | null | undefined,
  parentDeadline: Date | null | undefined,
): void {
  if (!subtaskDeadline || !parentDeadline) return;
  if (subtaskDeadline.getTime() > parentDeadline.getTime()) {
    throw ruleConflict("A subtask deadline cannot be later than its parent task's deadline");
  }
}

/** Copies only editable fields, so ownership and hierarchy cannot be changed. */
function toTaskChanges(input: CreateTaskInput | UpdateTaskInput): TaskChanges {
  return {
    title: input.title,
    description: input.description,
    deadline: input.deadline === undefined ? undefined : new Date(input.deadline),
    estimatedMinutes: input.estimatedMinutes,
    priority: input.priority,
    status: input.status,
  };
}

/** When both filters are present, the same task must match both. */
function matchesFilters(task: Task, filters: ListTasksQuery): boolean {
  return (
    (filters.status === undefined || task.status === filters.status) &&
    (filters.priority === undefined || task.priority === filters.priority)
  );
}

/**
 * Inputs must already be validated by the Zod schemas, and userId must come
 * from authentication.
 */
export function createTaskService(store: TaskStore) {
  return {
    /**
     * Returns main tasks with their subtasks. A main task is included when it or
     * any of its subtasks matches, and it keeps all of its subtasks. (D4/D5 pending)
     */
    async listTasks(userId: string, filters: ListTasksQuery): Promise<TaskWithSubtasks[]> {
      const tasks = await store.findAll(userId);
      return tasks
        .filter((task) => task.parentTaskId === null)
        .map((task) => ({
          ...task,
          subtasks: tasks.filter((subtask) => subtask.parentTaskId === task.id),
        }))
        .filter((task) =>
          [task, ...task.subtasks].some((candidate) => matchesFilters(candidate, filters)),
        );
    },

    /** Subtasks cannot have children, so their subtasks list is empty. */
    async getTask(userId: string, taskId: string): Promise<TaskWithSubtasks> {
      const task = await findOwnedTask(store, userId, taskId);
      const subtasks = await store.findSubtasks(userId, task.id);
      return { ...task, subtasks };
    },

    async createTask(userId: string, input: CreateTaskInput): Promise<Task> {
      const parentTaskId = input.parentTaskId ?? null;
      const fields = toTaskChanges(input);

      return store.transaction(async (tasks) => {
        if (parentTaskId !== null) {
          const parent = await findOwnedTask(tasks, userId, parentTaskId, 'Parent task not found');
          if (parent.parentTaskId !== null) {
            throw ruleConflict('A subtask cannot have its own subtasks');
          }
          assertDeadlineWithinParent(fields.deadline, parent.deadline);
        }
        return tasks.create({ ...fields, title: input.title, userId, parentTaskId });
      });
    },

    /** Also handles status changes. Moving tasks is deferred until D3 is decided. */
    async updateTask(userId: string, taskId: string, input: UpdateTaskInput): Promise<Task> {
      const changes = toTaskChanges(input);

      return store.transaction(async (tasks) => {
        const task = await findOwnedTask(tasks, userId, taskId);

        // Compare the new deadline with the stored deadlines of related tasks.
        if (changes.deadline !== undefined) {
          if (task.parentTaskId !== null) {
            const parent = await findOwnedTask(
              tasks,
              userId,
              task.parentTaskId,
              'Parent task not found',
            );
            assertDeadlineWithinParent(changes.deadline, parent.deadline);
          } else {
            for (const subtask of await tasks.findSubtasks(userId, task.id)) {
              assertDeadlineWithinParent(subtask.deadline, changes.deadline);
            }
          }
        }

        const updated = await tasks.update(userId, task.id, changes);
        if (updated === null) throw new NotFoundError('Task not found');
        return updated;
      });
    },

    async deleteTask(userId: string, taskId: string): Promise<void> {
      await store.transaction(async (tasks) => {
        const task = await findOwnedTask(tasks, userId, taskId);
        const subtasks = await tasks.findSubtasks(userId, task.id);
        if (subtasks.length > 0) {
          // Integration decision (approved contract): reject with 409; nothing is deleted or detached.
          throw new AppError(
            409,
            'TASK_HAS_SUBTASKS',
            'Delete or move the subtasks before deleting this task',
          );
        }
        if (!(await tasks.delete(userId, task.id))) throw new NotFoundError('Task not found');
      });
    },
  };
}

export type TaskService = ReturnType<typeof createTaskService>;
