import { Clock3 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../../../shared/components/EmptyState';
import { minutes } from '../../../shared/utils/format';
import { DeadlineBadge } from '../../tasks/components/DeadlineBadge';
import type { Task } from '../../tasks/types';

export function UpcomingDeadlines({ upcoming }: { upcoming: Task[] }) {
  return (
    <section className="panel deadlines-panel">
      <div className="section-heading">
        <div>
          <h2>Upcoming deadlines</h2>
          <p>Keep what's next in sight.</p>
        </div>
        <Clock3 size={20} />
      </div>
      {upcoming.length ? (
        upcoming.map((t) => (
          <Link className="deadline-row" key={t.id} to={`/tasks/${t.id}`}>
            <div>
              <strong>{t.title}</strong>
              <span>{minutes(t.estimatedMinutes)} estimated</span>
            </div>
            <DeadlineBadge task={t} />
          </Link>
        ))
      ) : (
        <EmptyState title="No upcoming deadlines" />
      )}
    </section>
  );
}
