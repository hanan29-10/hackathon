import {
  Check,
  ChevronDown,
  ChevronRight,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../../../shared/components/Badge';
import { ErrorMessage } from '../../../shared/components/ErrorMessage';
import { Modal } from '../../../shared/components/Modal';
import { minutes } from '../../../shared/utils/format';
import { useTasks } from '../hooks/useTasks';
import type { Task } from '../types';
import { DeadlineBadge } from './DeadlineBadge';
import { SubtaskList } from './SubtaskList';
import { TaskForm } from './TaskForm';

export function TaskCard({
  task,
  compact = false,
}: {
  task: Task;
  compact?: boolean;
}) {
  const { tasks, complete, remove } = useTasks();
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState(false);
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const subs = tasks.filter((t) => t.parentTaskId === task.id);
  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
      setDeleting(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={`task-card ${task.parentTaskId ? 'subtask' : ''}`}>
      <div className="task-row">
        <button
          disabled={busy}
          className={`task-check ${task.status === 'DONE' ? 'checked' : ''}`}
          aria-label={`${task.status === 'DONE' ? 'Reopen' : 'Complete'} ${task.title}`}
          onClick={() => act(() => complete(task))}
        >
          {task.status === 'DONE' && <Check size={14} />}
        </button>
        <div className="task-copy">
          <Link
            className={task.status === 'DONE' ? 'done' : ''}
            to={`/tasks/${task.parentTaskId ?? task.id}`}
          >
            {task.title}
          </Link>
          <div className="task-meta">
            <DeadlineBadge task={task} />
            <span>{minutes(task.estimatedMinutes)}</span>
            {subs.length > 0 && (
              <button
                className="text-button"
                aria-expanded={open}
                onClick={() => setOpen(!open)}
              >
                {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}{' '}
                {subs.filter((s) => s.status === 'DONE').length}/{subs.length}{' '}
                subtasks
              </button>
            )}
          </div>
        </div>
        <Badge value={task.priority} />
        {!compact && (
          <>
            <Badge value={task.status} />
            <div className="task-actions">
              {!task.parentTaskId && (
                <button
                  className="icon-button"
                  aria-label={`Add subtask to ${task.title}`}
                  onClick={() => setAdding(true)}
                >
                  <Plus size={17} />
                </button>
              )}
              <button
                className="icon-button"
                aria-label={`Edit ${task.title}`}
                onClick={() => setEdit(true)}
              >
                <Pencil size={16} />
              </button>
              <button
                className="icon-button"
                aria-label={`Delete ${task.title}`}
                onClick={() => setDeleting(true)}
              >
                <Trash2 size={16} />
              </button>
            </div>
          </>
        )}
      </div>
      {error && <ErrorMessage message={error} />}
      {open && <SubtaskList tasks={subs} />}
      {edit && <TaskForm task={task} onClose={() => setEdit(false)} />}
      {adding && (
        <TaskForm parentTaskId={task.id} onClose={() => setAdding(false)} />
      )}
      {deleting && (
        <Modal title="Delete this task?" onClose={() => setDeleting(false)}>
          <p>
            &ldquo;{task.title}&rdquo; will be deleted. Any subtasks may also be
            deleted by the backend. This action cannot be undone.
          </p>
          {error && <ErrorMessage message={error} />}
          <div className="form-actions">
            <button
              className="button secondary"
              onClick={() => setDeleting(false)}
            >
              Cancel
            </button>
            <button
              disabled={busy}
              className="button danger"
              onClick={() => act(() => remove(task.id))}
            >
              {busy ? 'Deleting...' : 'Delete task'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
