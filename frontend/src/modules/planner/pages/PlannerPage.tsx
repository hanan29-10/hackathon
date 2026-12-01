import { AlertTriangle, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../../../shared/api/api';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorMessage } from '../../../shared/components/ErrorMessage';
import { LoadingSpinner } from '../../../shared/components/LoadingSpinner';
import { minutes } from '../../../shared/utils/format';
import { demoMode } from '../../auth/demoSession';
import { ScheduleTimeline } from '../../schedule/components/ScheduleTimeline';
import { useTasks } from '../../tasks/hooks/useTasks';
import type { Plan } from '../types';

export function PlannerPage() {
  const { tasks, loading, error: taskError } = useTasks();
  const navigate = useNavigate();
  const [capacity, setCapacity] = useState(360);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [busy, setBusy] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState('');
  const unfinished = tasks.filter(
    (t) => t.status !== 'DONE' && !tasks.some((s) => s.parentTaskId === t.id),
  );
  const remaining = unfinished.reduce((sum, t) => sum + t.estimatedMinutes, 0);
  const taskSignature = JSON.stringify(tasks);
  useEffect(() => {
    setPlan(null);
  }, [taskSignature, capacity]);
  // Start from the user's saved daily availability (BE-006).
  useEffect(() => {
    api
      .availability()
      .then(setCapacity)
      .catch(() => undefined);
  }, []);
  const capacityOptions = [
    ...new Set([60, 120, 180, 240, 300, 360, 420, 480, capacity]),
  ].sort((a, b) => a - b);
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">FIND YOUR FLOW</span>
          <h1>A clearer path through your day.</h1>
          <p>Thoughtful planning, built around the time you actually have.</p>
        </div>
        <span className="feature-pill">
          <Sparkles size={15} /> Adaptive AI Planner
        </span>
      </div>
      <div className="planner-intro">
        <div className="ai-orb">
          <Sparkles size={30} />
        </div>
        <h2>Make a plan that makes sense.</h2>
        <p>
          We'll review unfinished work, deadlines, and capacity. You stay in
          control of what gets accepted.
        </p>
        <span className="muted">
          {demoMode
            ? 'Development demo: illustrative scheduling only. No AI service is connected.'
            : 'AI planning is verified only when the backend returns a successful response.'}
        </span>
      </div>
      {loading ? (
        <LoadingSpinner />
      ) : taskError ? (
        <ErrorMessage message={taskError} />
      ) : (
        <>
          <div className="planner-controls panel">
            <div>
              <span className="muted">Unfinished work</span>
              <strong>{minutes(remaining)}</strong>
              <span>{unfinished.length} schedulable task candidates</span>
            </div>
            <label>
              Available daily working time
              <select
                value={capacity}
                disabled={busy || applying}
                onChange={(e) => setCapacity(Number(e.target.value))}
              >
                {capacityOptions.map((n) => (
                  <option key={n} value={n}>
                    {n % 60 ? `${n} minutes` : `${n / 60} hours`} per day
                  </option>
                ))}
              </select>
            </label>
            <button
              className="button"
              disabled={busy || applying || !unfinished.length}
              onClick={async () => {
                setBusy(true);
                setError('');
                setPlan(null);
                try {
                  setPlan(await api.preview(capacity));
                } catch (e) {
                  setError((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              <Sparkles size={18} />
              {busy ? 'Building your preview...' : 'Optimize My Schedule'}
            </button>
          </div>
          {!unfinished.length && (
            <EmptyState title="You're all caught up">
              <Link to="/tasks">Add some work to plan</Link>
            </EmptyState>
          )}
          {error && <ErrorMessage message={error} />}
          {busy && <LoadingSpinner />}
          {plan && (
            <>
              <div className="section-heading">
                <div>
                  <h2>
                    {demoMode ? 'Demo schedule preview' : 'Your proposed plan'}
                  </h2>
                  <p>{plan.explanation}</p>
                </div>
                <span className="feature-pill">Review before accepting</span>
              </div>
              {plan.items.length ? (
                <ScheduleTimeline plan={plan} />
              ) : (
                <EmptyState title="No feasible time slots found">
                  <p>
                    Review the constraints below. Your deadlines have not
                    changed.
                  </p>
                </EmptyState>
              )}
              {plan.unschedulable.length > 0 && (
                <section className="risk-panel">
                  <h2>
                    <AlertTriangle size={20} /> Work that doesn't fit
                  </h2>
                  <p>
                    These tasks are excluded from the proposed schedule.
                    Consider reducing scope or revising availability; deadlines
                    will stay unchanged.
                  </p>
                  {plan.unschedulable.map((item, i) => (
                    <div key={i}>
                      <strong>
                        {tasks.find((t) => t.id === item.taskId)?.title ??
                          item.taskId}
                      </strong>
                      <p>{item.reason}</p>
                    </div>
                  ))}
                </section>
              )}
              <div className="plan-actions">
                <button
                  className="button secondary"
                  disabled={applying}
                  onClick={() => {
                    setPlan(null);
                    setError('');
                  }}
                >
                  Keep Current Plan
                </button>
                <button
                  className="button"
                  disabled={applying || !plan.items.length}
                  onClick={async () => {
                    setApplying(true);
                    setError('');
                    try {
                      const accepted = await api.apply(plan.id);
                      navigate('/schedule', { state: { accepted } });
                    } catch (e) {
                      setError((e as Error).message);
                    } finally {
                      setApplying(false);
                    }
                  }}
                >
                  {applying ? 'Accepting...' : 'Accept Plan'}
                </button>
              </div>
            </>
          )}
        </>
      )}
    </>
  );
}
