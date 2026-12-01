import type { NewTask, Task, TaskStore } from '../../src/modules/tasks/tasks.types.js';

/**
 * In-memory TaskStore for tests only. It does not prove anything about
 * PostgreSQL constraints, transactions or isolation levels.
 */
export function createFakeTaskStore() {
  const tasks: Task[] = [];
  const plannedTaskIds = new Set<string>();
  let nextId = 1;

  const find = (userId: string, taskId: string) =>
    tasks.find((task) => task.id === taskId && task.userId === userId);

  /** Adds a task directly, using the same defaults as the database contract. */
  function addTask(newTask: Partial<NewTask> = {}): Task {
    const now = new Date('2026-12-01T00:00:00Z');
    const task: Task = {
      id: `task-${nextId++}`,
      userId: newTask.userId ?? 'user-a',
      parentTaskId: newTask.parentTaskId ?? null,
      title: newTask.title ?? 'Task',
      description: newTask.description ?? null,
      deadline: newTask.deadline ?? new Date('2026-12-10T18:00:00Z'),
      estimatedMinutes: newTask.estimatedMinutes ?? null,
      priority: newTask.priority ?? 'MEDIUM',
      status: newTask.status ?? 'TODO',
      createdAt: now,
      updatedAt: now,
    };
    tasks.push(task);
    return task;
  }

  const store: TaskStore = {
    async findAll(userId) {
      return tasks.filter((task) => task.userId === userId);
    },
    async findById(userId, taskId) {
      return find(userId, taskId) ?? null;
    },
    async findSubtasks(userId, parentTaskId) {
      return tasks.filter((task) => task.userId === userId && task.parentTaskId === parentTaskId);
    },
    async hasPlanItems(userId, taskId) {
      return find(userId, taskId) !== undefined && plannedTaskIds.has(taskId);
    },
    async create(newTask) {
      return addTask(newTask);
    },
    async update(userId, taskId, changes) {
      const task = find(userId, taskId);
      if (!task) return null;
      // Like Prisma, ignore undefined values.
      const defined = Object.entries(changes).filter(([, value]) => value !== undefined);
      return Object.assign(task, Object.fromEntries(defined));
    },
    async delete(userId, taskId) {
      const task = find(userId, taskId);
      if (!task) return false;
      tasks.splice(tasks.indexOf(task), 1);
      return true;
    },
    async transaction(work) {
      return work(store);
    },
  };

  return { store, tasks, addTask, addPlanItem: (taskId: string) => plannedTaskIds.add(taskId) };
}
