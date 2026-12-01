import type { Plan } from '../modules/planner/types';
import type { Task, TaskInput } from '../modules/tasks/types';

const user = { id: 'demo-user', name: 'Joud', email: 'demo@taskflow.local' };
const date = (days: number, hour = 17) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};
let tasks: Task[] = [
  [
    '1',
    'Design the TaskFlow experience',
    'Shape a thoughtful, focused workspace.',
    2,
    120,
    'HIGH',
    'IN_PROGRESS',
    null,
  ],
  [
    '2',
    'Explore the visual direction',
    'Create a cohesive foundation.',
    1,
    45,
    'HIGH',
    'DONE',
    '1',
  ],
  [
    '3',
    'Build responsive components',
    'Make every screen feel at home.',
    2,
    75,
    'MEDIUM',
    'TODO',
    '1',
  ],
  [
    '4',
    'Connect the task API',
    'Bring the workspace to life with real data.',
    1,
    90,
    'HIGH',
    'TODO',
    null,
  ],
  [
    '5',
    'Review the planner contract',
    'Align preview and apply response shapes.',
    0,
    60,
    'MEDIUM',
    'TODO',
    null,
  ],
  [
    '6',
    'Prepare the team demo',
    'Walk through our core user journey.',
    3,
    30,
    'LOW',
    'DONE',
    null,
  ],
  [
    '7',
    'Document integration decisions',
    'Capture questions for the backend team.',
    -1,
    30,
    'MEDIUM',
    'TODO',
    null,
  ],
].map(
  ([id, title, description, days, minutes, priority, status, parent]) =>
    ({
      id,
      title,
      description,
      deadline: date(Number(days)),
      estimatedMinutes: minutes,
      priority,
      status,
      parentTaskId: parent,
      userId: user.id,
      createdAt: date(-3),
      updatedAt: date(0),
    }) as Task,
);
let current: Plan | null = null;
let preview: Plan | null = null;
const wait = () => new Promise((resolve) => setTimeout(resolve, 450));
export const demoApi = {
  async login(_email: string, _password: string) {
    await wait();
    return { accessToken: 'development-demo', user };
  },
  async register(name: string, email: string, _password: string) {
    await wait();
    return { accessToken: 'development-demo', user: { ...user, name, email } };
  },
  async me() {
    return user;
  },
  async tasks() {
    await wait();
    return [...tasks];
  },
  async task(id: string) {
    const task = tasks.find((t) => t.id === id);
    if (!task) throw new Error('Task not found');
    return task;
  },
  async create(data: TaskInput) {
    await wait();
    const task = {
      ...data,
      id: crypto.randomUUID(),
      userId: user.id,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    tasks = [...tasks, task];
    return task;
  },
  async update(id: string, data: Partial<TaskInput>) {
    await wait();
    tasks = tasks.map((t) =>
      t.id === id ? { ...t, ...data, updatedAt: new Date().toISOString() } : t,
    );
    return this.task(id);
  },
  async remove(id: string) {
    await wait();
    tasks = tasks.filter((t) => t.id !== id && t.parentTaskId !== id);
  },
  async availability() {
    return 360;
  },
  async preview(availableDailyMinutes: number) {
    await wait();
    const candidates = tasks
      .filter(
        (t) =>
          t.status !== 'DONE' && !tasks.some((s) => s.parentTaskId === t.id),
      )
      .sort((a, b) => a.deadline.localeCompare(b.deadline));
    let cursor = new Date();
    cursor.setMinutes(0, 0, 0);
    cursor.setHours(cursor.getHours() + 1);
    let used = 0;
    const plan: Plan = {
      id: crypto.randomUUID(),
      items: [],
      unschedulable: [],
      availableDailyMinutes,
      explanation:
        'DEMO: deterministic earliest-deadline illustration, not an AI optimization. Deadlines remain unchanged.',
    };
    for (const t of candidates) {
      const start = new Date(cursor);
      const end = new Date(start.getTime() + t.estimatedMinutes * 60000);
      if (
        used + t.estimatedMinutes > availableDailyMinutes ||
        end > new Date(t.deadline)
      ) {
        plan.unschedulable.push({
          taskId: t.id,
          reason:
            'Cannot fit within today’s capacity and the existing deadline.',
        });
        continue;
      }
      plan.items.push({
        taskId: t.id,
        start: start.toISOString(),
        end: end.toISOString(),
        risk: 'LOW',
        explanation: 'Earlier deadline first; fits today’s remaining capacity.',
      });
      cursor = end;
      used += t.estimatedMinutes;
    }
    preview = plan;
    return plan;
  },
  async apply(planId: string) {
    await wait();
    if (!preview || preview.id !== planId)
      throw new Error('Preview expired. Generate another plan.');
    current = structuredClone(preview);
    return current;
  },
  async current() {
    await wait();
    return current;
  },
};
