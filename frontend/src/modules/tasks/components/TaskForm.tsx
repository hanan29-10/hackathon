import { useState } from 'react';
import { ErrorMessage } from '../../../shared/components/ErrorMessage';
import { Modal } from '../../../shared/components/Modal';
import { useTasks } from '../hooks/useTasks';
import type { Task, TaskInput } from '../types';

export function TaskForm({
  task,
  parentTaskId = null,
  onClose,
}: {
  task?: Task;
  parentTaskId?: string | null;
  onClose: () => void;
}) {
  const { save, tasks } = useTasks();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const localDate = (value: string) => {
    const d = new Date(value);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
  };
  return (
    <Modal
      title={
        task ? 'Edit task' : parentTaskId ? 'Add subtask' : 'Create a task'
      }
      onClose={onClose}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError('');
          const f = new FormData(e.currentTarget);
          const data: TaskInput = {
            title: String(f.get('title')).trim(),
            description: String(f.get('description')).trim(),
            deadline: new Date(String(f.get('deadline'))).toISOString(),
            estimatedMinutes: Number(f.get('estimatedMinutes')),
            priority: f.get('priority') as TaskInput['priority'],
            status: f.get('status') as TaskInput['status'],
            parentTaskId: task?.parentTaskId ?? parentTaskId,
          };
          const parent = tasks.find((t) => t.id === data.parentTaskId);
          if (!data.title) {
            setError('Enter a task title.');
            setBusy(false);
            return;
          }
          if (parent && new Date(data.deadline) > new Date(parent.deadline)) {
            setError('A subtask deadline must be within its parent deadline.');
            setBusy(false);
            return;
          }
          try {
            await save(data, task?.id);
            onClose();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Task title
          <input
            name="title"
            required
            maxLength={180}
            defaultValue={task?.title}
            autoFocus
            placeholder="What needs to get done?"
          />
        </label>
        <label>
          Description
          <textarea
            name="description"
            rows={3}
            defaultValue={task?.description}
            placeholder="Add context, notes, or a definition of done"
          />
        </label>
        <div className="form-grid">
          <label>
            Deadline
            <input
              type="datetime-local"
              name="deadline"
              required
              defaultValue={task ? localDate(task.deadline) : ''}
            />
          </label>
          <label>
            Estimated minutes
            <input
              name="estimatedMinutes"
              type="number"
              min="1"
              max="100000"
              required
              defaultValue={task?.estimatedMinutes ?? 30}
            />
          </label>
          <label>
            Priority
            <select name="priority" defaultValue={task?.priority ?? 'MEDIUM'}>
              <option>LOW</option>
              <option>MEDIUM</option>
              <option>HIGH</option>
            </select>
          </label>
          <label>
            Status
            <select name="status" defaultValue={task?.status ?? 'TODO'}>
              <option value="TODO">To do</option>
              <option value="IN_PROGRESS">In progress</option>
              <option value="DONE">Done</option>
            </select>
          </label>
        </div>
        {error && <ErrorMessage message={error} />}
        <div className="form-actions">
          <button type="button" className="button secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="button" disabled={busy}>
            {busy ? 'Saving...' : 'Save task'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
