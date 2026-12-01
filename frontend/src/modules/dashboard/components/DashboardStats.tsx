import {
  Activity,
  AlertCircle,
  CheckCheck,
  Clock3,
  ListTodo,
} from 'lucide-react';
import type { Task } from '../../tasks/types';

export function DashboardStats({
  main,
  active,
  due,
  overdue,
  done,
}: {
  main: Task[];
  active: Task[];
  due: Task[];
  overdue: Task[];
  done: number;
}) {
  return (
    <div className="stats">
      {[
        [ListTodo, 'Total tasks', main.length, 'All your main tasks'],
        [CheckCheck, 'Completed', done, 'One step closer'],
        [Activity, 'Active tasks', active.length, 'Work in motion'],
        [Clock3, 'Due soon', due.length, 'Within the next 3 days'],
        [AlertCircle, 'Overdue', overdue.length, 'Needs your attention'],
      ].map(([Icon, title, count, caption]) => {
        const I = Icon as typeof ListTodo;
        return (
          <div className="stat" key={String(title)}>
            <div className="stat-title">
              <span>{String(title)}</span>
              <I size={18} />
            </div>
            <strong>{String(count)}</strong>
            <span className="muted">{String(caption)}</span>
          </div>
        );
      })}
    </div>
  );
}
