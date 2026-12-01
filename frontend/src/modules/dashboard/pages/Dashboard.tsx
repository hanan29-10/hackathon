import { Plus } from 'lucide-react';
import { useState } from 'react';
import { ErrorMessage } from '../../../shared/components/ErrorMessage';
import { LoadingSpinner } from '../../../shared/components/LoadingSpinner';
import { useAuth } from '../../auth/hooks/useAuth';
import { AIRecommendationCard } from '../../planner/components/AIRecommendationCard';
import { TaskForm } from '../../tasks/components/TaskForm';
import { useTasks } from '../../tasks/hooks/useTasks';
import { DashboardStats } from '../components/DashboardStats';
import { PlannerTip } from '../components/PlannerTip';
import { TaskProgress } from '../components/TaskProgress';
import { TodayFocus } from '../components/TodayFocus';
import { UpcomingDeadlines } from '../components/UpcomingDeadlines';

export function Dashboard() {
  const { user } = useAuth();
  const { tasks, loading, error, refresh } = useTasks();
  const [adding, setAdding] = useState(false);
  const main = tasks.filter((t) => !t.parentTaskId);
  const active = main.filter((t) => t.status !== 'DONE');
  const now = Date.now();
  const due = active.filter(
    (t) =>
      +new Date(t.deadline) >= now &&
      +new Date(t.deadline) <= now + 3 * 86400000,
  );
  const overdue = active.filter((t) => +new Date(t.deadline) < now);
  const done = main.filter((t) => t.status === 'DONE').length;
  const percent = main.length ? Math.round((done / main.length) * 100) : 0;
  const upcoming = [...active]
    .sort((a, b) => a.deadline.localeCompare(b.deadline))
    .slice(0, 4);
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">YOUR WORK, IN PERSPECTIVE</span>
          <h1>
            Let's make today count, {user?.name.split(' ')[0]}{' '}
            <span className="greeting">✳</span>
          </h1>
          <p>Clear priorities. A little momentum. You've got this.</p>
        </div>
        <button className="button" onClick={() => setAdding(true)}>
          <Plus size={18} /> New task
        </button>
      </div>
      {loading ? (
        <LoadingSpinner />
      ) : error ? (
        <ErrorMessage message={error} retry={refresh} />
      ) : (
        <>
          <DashboardStats
            main={main}
            active={active}
            due={due}
            overdue={overdue}
            done={done}
          />
          <AIRecommendationCard />
          <div className="dashboard-grid">
            <TodayFocus upcoming={upcoming} onAdd={() => setAdding(true)} />
            <TaskProgress percent={percent} done={done} main={main} />
            <UpcomingDeadlines upcoming={upcoming} />
            <PlannerTip />
          </div>
        </>
      )}
      {adding && <TaskForm onClose={() => setAdding(false)} />}
    </>
  );
}
