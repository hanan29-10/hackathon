import type { Task } from '../types';
import { TaskCard } from './TaskCard';

export function SubtaskList({ tasks }: { tasks: Task[] }) {
  return (
    <div className="subtask-list">
      {tasks.map((t) => (
        <TaskCard key={t.id} task={t} />
      ))}
    </div>
  );
}
