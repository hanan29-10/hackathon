import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge } from '../../../shared/components/Badge';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorMessage } from '../../../shared/components/ErrorMessage';
import { LoadingSpinner } from '../../../shared/components/LoadingSpinner';
import { ProgressBar } from '../../../shared/components/ProgressBar';
import { minutes } from '../../../shared/utils/format';
import { DeadlineBadge } from '../components/DeadlineBadge';
import { SubtaskList } from '../components/SubtaskList';
import { TaskForm } from '../components/TaskForm';
import { useTasks } from '../hooks/useTasks';

export function TaskDetails() {
  const { id } = useParams();
  const { tasks, loading, error, refresh } = useTasks();
  const [adding, setAdding] = useState(false);
  const [edit, setEdit] = useState(false);
  const task = tasks.find((t) => t.id === id);
  if (loading) return <LoadingSpinner />;
  if (error) return <ErrorMessage message={error} retry={refresh} />;
  if (!task)
    return (
      <EmptyState title="Task not found">
        <Link to="/tasks">Back to tasks</Link>
      </EmptyState>
    );
  const subs = tasks.filter((t) => t.parentTaskId === id);
  const progress = subs.length
    ? Math.round(
        (subs.filter((s) => s.status === 'DONE').length / subs.length) * 100,
      )
    : task.status === 'DONE'
      ? 100
      : 0;
  const remaining = subs.length
    ? subs
        .filter((s) => s.status !== 'DONE')
        .reduce((sum, s) => sum + s.estimatedMinutes, 0)
    : task.status === 'DONE'
      ? 0
      : task.estimatedMinutes;
  return (
    <>
      <Link className="back-link" to="/tasks">
        Back to tasks
      </Link>
      <div className="page-heading">
        <div>
          <span className="eyebrow">TASK DETAILS</span>
          <h1>{task.title}</h1>
          <p>{task.description || 'No description added.'}</p>
        </div>
        <button className="button secondary" onClick={() => setEdit(true)}>
          Edit task
        </button>
      </div>
      <div className="detail-facts panel">
        <div>
          <span>Deadline</span>
          <DeadlineBadge task={task} />
        </div>
        <div>
          <span>Priority</span>
          <Badge value={task.priority} />
        </div>
        <div>
          <span>Status</span>
          <Badge value={task.status} />
        </div>
        <div>
          <span>Remaining work</span>
          <strong>{minutes(remaining)}</strong>
        </div>
      </div>
      <section className="panel">
        <div className="section-heading">
          <h2>Task progress</h2>
          <strong>{progress}%</strong>
        </div>
        <ProgressBar value={progress} />
        <p className="muted">
          {subs.length
            ? 'Based on completed subtasks. The main task status is managed separately.'
            : 'Based on this task’s completion status.'}
        </p>
      </section>
      <section className="panel">
        <div className="section-heading">
          <h2>
            Subtasks <span className="count">{subs.length}</span>
          </h2>
          {!task.parentTaskId && (
            <button
              className="button secondary"
              onClick={() => setAdding(true)}
            >
              <Plus size={16} /> Add subtask
            </button>
          )}
        </div>
        {subs.length ? (
          <SubtaskList tasks={subs} />
        ) : (
          <EmptyState
            title={
              task.parentTaskId
                ? 'This is a subtask'
                : 'Break it into smaller steps'
            }
          >
            <p>Only one level of subtasks is supported.</p>
          </EmptyState>
        )}
      </section>
      {adding && (
        <TaskForm parentTaskId={task.id} onClose={() => setAdding(false)} />
      )}
      {edit && <TaskForm task={task} onClose={() => setEdit(false)} />}
    </>
  );
}
