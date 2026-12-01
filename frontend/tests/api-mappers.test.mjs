// Frontend API compatibility (UNIT): maps real BE-005 / error-envelope shapes to the UI models.
// The end-to-end adapter journey against the real backend + PostgreSQL lives in
// backend/tests/integration/api.db.test.ts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fromAccepted, fromPreview } from '../src/modules/planner/mappers.ts';
import { errorMessage } from '../src/shared/api/errorMessage.ts';

const preview = {
  proposal: { id: 'signed.proposal.id', dailyAvailableMinutes: 180 },
  schedule: {
    scheduledTasks: [
      {
        taskId: 'a',
        riskStatus: 'ON_TRACK',
        reasons: [
          {
            code: 'ORDERED_BY_EARLIEST_DEADLINE',
            message: 'Ordered by deadline.',
          },
        ],
        slots: [
          {
            start: '2026-12-01T06:00:00.000Z',
            end: '2026-12-01T07:00:00.000Z',
          },
          {
            start: '2026-12-02T06:00:00.000Z',
            end: '2026-12-02T06:30:00.000Z',
          },
        ],
      },
      {
        taskId: 'b',
        riskStatus: 'LATE',
        reasons: [
          { code: 'COMPETING_WORK_BEFORE_DEADLINE', message: 'Ends late.' },
        ],
        slots: [
          {
            start: '2026-12-02T06:30:00.000Z',
            end: '2026-12-02T07:00:00.000Z',
          },
        ],
      },
    ],
    unschedulableTasks: [
      {
        taskId: 'c',
        reasons: [{ code: 'EXCEEDS_PLANNING_HORIZON', message: 'Too big.' }],
      },
    ],
  },
  tasksMissingEstimate: [{ taskId: 'd', title: 'D' }],
  advice: {
    aiGenerated: false,
    summary: 'Planner summary (rule-based, no AI model connected).',
    recommendations: ['Do X.'],
  },
};

test('preview maps every slot, risk, exclusion and the signed proposal id', () => {
  const plan = fromPreview(preview);
  assert.equal(plan.id, 'signed.proposal.id');
  assert.equal(plan.availableDailyMinutes, 180);
  assert.deepEqual(
    plan.items.map((i) => [i.taskId, i.risk]),
    [
      ['a', 'LOW'],
      ['a', 'LOW'],
      ['b', 'HIGH'],
    ],
  );
  assert.deepEqual(
    plan.unschedulable.map((u) => u.taskId),
    ['c', 'd'],
  );
  assert.match(plan.explanation, /no AI model connected/);
});

test('accepted plan maps to the schedule view, and the empty state maps to null', () => {
  assert.equal(
    fromAccepted({ planVersion: null, dailyAvailableMinutes: 240, items: [] }),
    null,
  );
  const plan = fromAccepted({
    planVersion: 3,
    dailyAvailableMinutes: 240,
    items: [
      {
        taskId: 'a',
        plannedStart: '2026-12-01T06:00:00.000Z',
        plannedEnd: '2026-12-01T07:00:00.000Z',
        deadlineRisk: 'LATE',
      },
    ],
  });
  assert.equal(plan.id, 'plan-v3');
  assert.deepEqual(plan.items[0], {
    taskId: 'a',
    start: '2026-12-01T06:00:00.000Z',
    end: '2026-12-01T07:00:00.000Z',
    risk: 'HIGH',
    explanation:
      'Accepted with a known deadline conflict: this session ends after the deadline.',
  });
});

test('error messages come from the backend error envelope', () => {
  assert.equal(
    errorMessage({ error: { code: 'CONFLICT', message: 'Nope' } }, 409),
    'Nope',
  );
  assert.equal(
    errorMessage(
      {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed',
          details: [{ path: 'deadline', message: 'deadline is required' }],
        },
      },
      400,
    ),
    'Request validation failed: deadline - deadline is required',
  );
  assert.equal(errorMessage({ message: 'legacy' }, 400), 'legacy');
  assert.equal(errorMessage(null, 502), 'Request failed (502)');
});
