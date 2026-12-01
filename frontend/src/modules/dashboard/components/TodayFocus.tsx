import { Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../../../shared/components/EmptyState';
import { TaskCard } from '../../tasks/components/TaskCard';
import type { Task } from '../../tasks/types';

export function TodayFocus({
  upcoming,
  onAdd,
}: {
  upcoming: Task[];
  onAdd: () => void;
}) {
  return (
    <section className="panel">
      <div className="section-heading">
        <div>
          <h2>Today's focus</h2>
          <p>A few next steps to move things forward.</p>
        </div>
        <Link to="/tasks">View all tasks</Link>
      </div>
      {upcoming.length ? (
        upcoming
          .slice(0, 3)
          .map((t) => <TaskCard task={t} compact key={t.id} />)
      ) : (
        <EmptyState title="A clear slate">
          <p>Create a task to find your next focus.</p>
        </EmptyState>
      )}
      <button className="add-task" onClick={onAdd}>
        <Plus size={16} /> Add a new task
      </button>
    </section>
  );
}
