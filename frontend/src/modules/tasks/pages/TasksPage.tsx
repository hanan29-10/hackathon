import { Plus } from 'lucide-react';
import { useState } from 'react';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorMessage } from '../../../shared/components/ErrorMessage';
import { LoadingSpinner } from '../../../shared/components/LoadingSpinner';
import { TaskCard } from '../components/TaskCard';
import { TaskForm } from '../components/TaskForm';
import { useTasks } from '../hooks/useTasks';

export function TasksPage() {
  const { tasks, loading, error, refresh } = useTasks();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [adding, setAdding] = useState(false);
  const main = tasks.filter(
    (t) =>
      !t.parentTaskId &&
      t.title.toLowerCase().includes(search.toLowerCase()) &&
      (!status || t.status === status) &&
      (!priority || t.priority === priority),
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">ONE THING AT A TIME</span>
          <h1>My tasks</h1>
          <p>A home for every idea, next step, and small win.</p>
        </div>
        <button className="button" onClick={() => setAdding(true)}>
          <Plus size={18} /> New task
        </button>
      </div>
      <div className="filters">
        <label className="search-label">
          Search tasks
          <input
            type="search"
            placeholder="Search by title..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <label>
          Status
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            <option value="TODO">To do</option>
            <option value="IN_PROGRESS">In progress</option>
            <option value="DONE">Done</option>
          </select>
        </label>
        <label>
          Priority
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
          >
            <option value="">All priorities</option>
            <option>LOW</option>
            <option>MEDIUM</option>
            <option>HIGH</option>
          </select>
        </label>
      </div>
      <section className="panel">
        <div className="section-heading">
          <h2>
            Your tasks <span className="count">{main.length}</span>
          </h2>
          <span className="muted">Expand a task to see subtasks</span>
        </div>
        {loading ? (
          <LoadingSpinner />
        ) : error ? (
          <ErrorMessage message={error} retry={refresh} />
        ) : main.length ? (
          main.map((t) => <TaskCard key={t.id} task={t} />)
        ) : (
          <EmptyState title="No tasks here yet">
            <p>Create a task or adjust your filters.</p>
          </EmptyState>
        )}
      </section>
      {adding && <TaskForm onClose={() => setAdding(false)} />}
    </>
  );
}
