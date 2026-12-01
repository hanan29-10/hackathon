import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useState,
} from 'react';
import { api } from '../../../shared/api/api';
import type { Task, TaskInput } from '../types';

const TaskContext = createContext<{
  tasks: Task[];
  loading: boolean;
  error: string;
  refresh: () => Promise<void>;
  save: (data: TaskInput, id?: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
  complete: (task: Task) => Promise<void>;
}>(null!);
export function TaskProvider({ children }: { children: ReactNode }) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const refresh = async () => {
    setLoading(true);
    setError('');
    try {
      setTasks(await api.tasks());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void refresh();
  }, []);
  const save = async (data: TaskInput, id?: string) => {
    const task = id ? await api.update(id, data) : await api.create(data);
    setTasks((old) =>
      id ? old.map((t) => (t.id === id ? task : t)) : [...old, task],
    );
  };
  const remove = async (id: string) => {
    await api.remove(id);
    await refresh();
  };
  const complete = async (task: Task) => {
    const updated = await api.update(task.id, {
      status: task.status === 'DONE' ? 'TODO' : 'DONE',
    });
    setTasks((old) => old.map((t) => (t.id === task.id ? updated : t)));
  };
  return (
    <TaskContext.Provider
      value={{ tasks, loading, error, refresh, save, remove, complete }}
    >
      {children}
    </TaskContext.Provider>
  );
}
export const useTasks = () => useContext(TaskContext);
