import { Link } from 'react-router-dom';
import { Badge } from '../../../shared/components/Badge';
import { ErrorMessage } from '../../../shared/components/ErrorMessage';
import { minutes } from '../../../shared/utils/format';
import type { Plan } from '../../planner/types';
import { useTasks } from '../../tasks/hooks/useTasks';

export function ScheduleTimeline({ plan }: { plan: Plan }) {
  const { tasks } = useTasks();
  const dates = [
    ...new Set(plan.items.map((i) => new Date(i.start).toLocaleDateString())),
  ];
  return (
    <>
      {dates.map((date) => {
        const items = plan.items
          .filter((i) => new Date(i.start).toLocaleDateString() === date)
          .sort((a, b) => a.start.localeCompare(b.start));
        const total = items.reduce(
          (sum, i) => sum + (+new Date(i.end) - +new Date(i.start)) / 60000,
          0,
        );
        return (
          <section className="panel" key={date}>
            <div className="section-heading">
              <h2>
                {new Date(items[0].start).toLocaleDateString(undefined, {
                  weekday: 'long',
                  month: 'long',
                  day: 'numeric',
                })}
              </h2>
              <span className="muted">
                {minutes(total)} scheduled ..{' '}
                {minutes(Math.max(0, plan.availableDailyMinutes - total))}{' '}
                available
              </span>
            </div>
            {total > plan.availableDailyMinutes && (
              <ErrorMessage message="This day exceeds the available working time. Review the plan before accepting." />
            )}
            <div className="timeline">
              {items.map((item, index) => {
                const task = tasks.find((t) => t.id === item.taskId);
                const late =
                  task && +new Date(item.end) > +new Date(task.deadline);
                return (
                  <div className="timeline-row" key={`${item.taskId}-${index}`}>
                    <div className="timeline-time">
                      {new Date(item.start).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                      <span>
                        {new Date(item.end).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <div className="timeline-content">
                      <div className="section-heading">
                        <Link
                          to={`/tasks/${task?.parentTaskId ?? item.taskId}`}
                        >
                          {task?.title ?? `Task ${item.taskId}`}
                        </Link>
                        <Badge value={task?.status ?? 'TODO'} />
                      </div>
                      <p>{item.explanation}</p>
                      <span
                        className={
                          late || item.risk === 'HIGH' ? 'late' : 'muted'
                        }
                      >
                        {late
                          ? 'Ends after deadline'
                          : item.risk === 'HIGH'
                            ? 'Deadline at risk'
                            : 'Within planned time'}
                        {task
                          ? ` . Due ${new Date(task.deadline).toLocaleString()}`
                          : ''}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </>
  );
}
