import { request } from '../../shared/api/client';
import type { Task, TaskInput } from './types';

/** Task as returned by BE-003 (nullable columns, nested subtasks on reads). */
export interface ApiTask extends Omit<
  Task,
  'description' | 'estimatedMinutes'
> {
  description: string | null;
  estimatedMinutes: number | null;
  subtasks?: ApiTask[];
}

/** Maps a backend task to the UI model without changing any stored value. */
export function toTask({ subtasks: _subtasks, ...task }: ApiTask): Task {
  return {
    ...task,
    description: task.description ?? '',
    // Main tasks may have no estimate in the database; the UI shows 0m.
    estimatedMinutes: task.estimatedMinutes ?? 0,
  };
}

/** GET /api/tasks nests subtasks under main tasks; the UI works on a flat list. */
export function flattenTasks(tasks: ApiTask[]): Task[] {
  return tasks.flatMap((task) => [
    toTask(task),
    ...(task.subtasks ?? []).map(toTask),
  ]);
}

export const tasksApi = {
  tasks: async () => flattenTasks(await request<ApiTask[]>('/api/tasks')),
  task: async (id: string) =>
    toTask(await request<ApiTask>(`/api/tasks/${encodeURIComponent(id)}`)),
  create: async (data: TaskInput) =>
    toTask(
      await request<ApiTask>('/api/tasks', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    ),
  /** BE-003 rejects parentTaskId on PATCH (tasks cannot be moved), so it is never sent. */
  update: async (id: string, data: Partial<TaskInput>) => {
    const { parentTaskId: _parentTaskId, ...changes } = data;
    return toTask(
      await request<ApiTask>(`/api/tasks/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(changes),
      }),
    );
  },
  remove: (id: string) =>
    request<void>(`/api/tasks/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};
