import { Clock3 } from 'lucide-react';
import { dateLabel } from '../../../shared/utils/format';
import type { Task } from '../types';

export function DeadlineBadge({ task }: { task: Task }) {
  const late = task.status !== 'DONE' && new Date(task.deadline) < new Date();
  return (
    <span className={late ? 'deadline late' : 'deadline'}>
      <Clock3 size={14} />
      {dateLabel(task.deadline)}
      {late ? ' - Overdue' : ''}
    </span>
  );
}
