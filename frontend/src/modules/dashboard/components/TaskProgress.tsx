import { ProgressBar } from '../../../shared/components/ProgressBar';
import type { Task } from '../../tasks/types';

export function TaskProgress({
  percent,
  done,
  main,
}: {
  percent: number;
  done: number;
  main: Task[];
}) {
  return (
    <section className="panel progress-panel">
      <span className="eyebrow">SMALL STEPS ADD UP</span>
      <h2>Your progress</h2>
      <div
        className="progress-ring"
        style={{
          background: `conic-gradient(var(--color-primary) ${percent}%, var(--color-border) 0)`,
        }}
      >
        <div>
          <strong>{percent}%</strong>
          <span>completed</span>
        </div>
      </div>
      <ProgressBar value={percent} />
      <p>
        <strong>
          {done} of {main.length}
        </strong>{' '}
        main tasks completed
      </p>
      <span className="muted">Make space to celebrate every finish.</span>
    </section>
  );
}
