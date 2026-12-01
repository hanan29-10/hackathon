import { CalendarDays, Clock3, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../../shared/api/api';
import { ApiError } from '../../../shared/api/client';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorMessage } from '../../../shared/components/ErrorMessage';
import { LoadingSpinner } from '../../../shared/components/LoadingSpinner';
import { minutes } from '../../../shared/utils/format';
import type { Plan } from '../../planner/types';
import { ScheduleTimeline } from '../components/ScheduleTimeline';

export function SchedulePage() {
  const [plan, setPlan] = useState<Plan | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = async () => {
    setLoading(true);
    setError('');
    try {
      setPlan(await api.current());
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) setPlan(null);
      else setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void load();
  }, []);
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">SPACE FOR YOUR BEST WORK</span>
          <h1>My schedule</h1>
          <p>Your accepted plan, one focused day at a time.</p>
        </div>
        <Link className="button secondary" to="/ai-planner">
          <Sparkles size={17} /> Review a new plan
        </Link>
      </div>
      {loading ? (
        <LoadingSpinner />
      ) : error ? (
        <ErrorMessage message={error} retry={load} />
      ) : plan?.items.length ? (
        <>
          <div className="schedule-summary">
            <CalendarDays />
            <span>{plan.items.length} planned work sessions</span>
            <Clock3 />
            <span>
              {minutes(
                plan.items.reduce(
                  (sum, i) =>
                    sum + (+new Date(i.end) - +new Date(i.start)) / 60000,
                  0,
                ),
              )}{' '}
              total scheduled
            </span>
          </div>
          <ScheduleTimeline plan={plan} />
          {plan.unschedulable.length > 0 && (
            <div className="risk-panel">
              {plan.unschedulable.length} tasks could not be scheduled. Review
              them in AI Planner.
            </div>
          )}
        </>
      ) : (
        <section className="panel">
          <EmptyState title="A little space for what's next">
            <p>
              No plan has been accepted yet. Review a proposed schedule to get
              started.
            </p>
            <Link className="button" to="/ai-planner">
              Open AI Planner
            </Link>
          </EmptyState>
        </section>
      )}
    </>
  );
}
