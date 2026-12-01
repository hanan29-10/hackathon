/**
 * BE-005 planner service — UNIT / MOCK-BASED tests (in-memory repository).
 * These do NOT prove database persistence; see tests/integration/*.db.test.ts.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import { createPlanAdvisor, deterministicAdvice, type PlanAdvisorProvider } from '../../src/modules/planner/advisor.js';
import type {
  NewPlanItem,
  PlannerRepository,
  PlannerState,
  PlannerTaskRow,
  StoredPlanItem,
} from '../../src/modules/planner/planner.repository.js';
import { assertPlanItemsValid, createPlannerService } from '../../src/modules/planner/planner.service.js';
import { AppError } from '../../src/shared/errors.js';

const SECRET = 'unit-test-secret-with-at-least-32-characters!!';
const NOW = new Date('2026-12-01T06:00:00Z'); // 09:00 in Riyadh
const TZ = 'Asia/Riyadh';

function task(id: string, overrides: Partial<PlannerTaskRow> = {}): PlannerTaskRow {
  return {
    id,
    parentTaskId: null,
    title: `Task ${id}`,
    deadline: new Date('2026-12-05T15:00:00Z'),
    estimatedMinutes: 60,
    priority: 'MEDIUM',
    status: 'TODO',
    updatedAt: new Date('2026-11-30T00:00:00Z'),
    ...overrides,
  };
}

/** In-memory repository that mimics the Prisma one, including atomic apply. */
function memoryRepo(initial: Record<string, PlannerState>) {
  const states = structuredClone(initial);
  const plans: Record<string, StoredPlanItem[]> = {};
  const repo: PlannerRepository = {
    async loadState(userId) {
      return states[userId] ? structuredClone(states[userId]) : null;
    },
    async applyPlan(userId, decide) {
      const state = structuredClone(states[userId]!);
      const items = decide(state);
      const planVersion = state.latestPlanVersion + 1;
      const byId = new Map(state.tasks.map((t) => [t.id, t]));
      plans[userId] = [
        ...(plans[userId] ?? []),
        ...items.map((i: NewPlanItem, n) => {
          const { id: _id, updatedAt: _u, ...taskFields } = byId.get(i.taskId)!;
          return { ...i, id: `pi-${planVersion}-${n}`, planVersion, createdAt: NOW, task: taskFields };
        }),
      ];
      states[userId]!.latestPlanVersion = planVersion;
      return planVersion;
    },
    async findLatestPlan(userId) {
      const rows = plans[userId] ?? [];
      if (!rows.length) return null;
      const planVersion = Math.max(...rows.map((r) => r.planVersion));
      return { planVersion, items: rows.filter((r) => r.planVersion === planVersion) };
    },
  };
  return { repo, states, plans };
}

let clock: Date;
const service = (repo: PlannerRepository, provider: PlanAdvisorProvider | null = null) =>
  createPlannerService({ repository: repo, advisor: createPlanAdvisor({ provider, timeoutMs: 50 }), clock: () => clock });

const expectAppError = async (promise: Promise<unknown>, status: number, code: string) => {
  const error = await promise.catch((e: unknown) => e);
  expect(error).toBeInstanceOf(AppError);
  expect(error).toMatchObject({ statusCode: status, code });
};

beforeEach(() => {
  process.env.JWT_SECRET = SECRET;
  clock = NOW;
});

const baseState = (): PlannerState => ({
  dailyAvailableMinutes: 120,
  latestPlanVersion: 0,
  tasks: [
    task('parent', { estimatedMinutes: null, deadline: new Date('2026-12-04T15:00:00Z') }),
    task('sub-1', { parentTaskId: 'parent', estimatedMinutes: 90, priority: 'HIGH' }),
    task('sub-2', { parentTaskId: 'parent', estimatedMinutes: 30 }),
    task('solo', { estimatedMinutes: 45, deadline: new Date('2026-12-02T15:00:00Z') }),
    task('done', { status: 'DONE', estimatedMinutes: 500 }),
    task('no-estimate', { estimatedMinutes: null }),
  ],
});

describe('planner preview (unit)', () => {
  it('schedules leaf tasks only, never counts parent + subtasks twice, excludes DONE, flags missing estimates', async () => {
    const { repo } = memoryRepo({ u1: baseState() });
    const res = await service(repo).preview('u1', TZ);

    expect(res.schedule.summary.totalRequiredMinutes).toBe(90 + 30 + 45);
    expect(res.schedule.orderedTaskIds.sort()).toEqual(['solo', 'sub-1', 'sub-2']);
    expect(res.schedule.excludedTasks.map((e) => [e.taskId, e.reasons[0]!.code]).sort()).toEqual([
      ['done', 'TASK_COMPLETED'],
      ['parent', 'PARENT_TASK_HAS_SUBTASKS'],
    ]);
    expect(res.tasksMissingEstimate).toEqual([{ taskId: 'no-estimate', title: 'Task no-estimate' }]);
    // 09:00 Riyadh = 06:00Z; 120 min/day.
    expect(res.proposal.items[0]).toMatchObject({ plannedStart: '2026-12-01T06:00:00.000Z' });
    expect(res.proposal.dailyAvailableMinutes).toBe(120);
  });

  it('does not write anything and leaves deadlines unchanged', async () => {
    const { repo, plans, states } = memoryRepo({ u1: baseState() });
    const before = structuredClone(states.u1);
    const res = await service(repo).preview('u1', TZ);
    expect(plans.u1).toBeUndefined();
    expect(states.u1).toEqual(before);
    const solo = res.schedule.scheduledTasks.find((t) => t.taskId === 'solo')!;
    expect(solo.deadline).toBe('2026-12-02T15:00:00.000Z');
  });

  it('returns deterministic, clearly non-AI advice by default', async () => {
    const { repo } = memoryRepo({ u1: baseState() });
    const { advice } = await service(repo).preview('u1', TZ);
    expect(advice).toMatchObject({ source: 'DETERMINISTIC_FALLBACK', aiGenerated: false, provider: null });
    expect(advice.summary).toContain('no AI model connected');
    expect(advice.recommendations.join(' ')).toContain('Add an estimated duration');
  });

  it('rejects unknown users', async () => {
    const { repo } = memoryRepo({});
    await expectAppError(service(repo).preview('ghost', TZ), 401, 'UNAUTHORIZED');
  });
});

describe('planner apply (unit)', () => {
  it('accepts an unmodified proposal and persists every slot under planVersion 1', async () => {
    const { repo, plans } = memoryRepo({ u1: baseState() });
    const svc = service(repo);
    const preview = await svc.preview('u1', TZ);
    const accepted = await svc.apply('u1', { proposalId: preview.proposal.id });
    expect(accepted.planVersion).toBe(1);
    expect(plans.u1!.map((p) => [p.taskId, p.plannedStart.toISOString(), p.plannedEnd.toISOString()])).toEqual(
      preview.proposal.items.map((i) => [i.taskId, i.plannedStart, i.plannedEnd]),
    );
  });

  it('accepts an echoed item list only if it is identical', async () => {
    const { repo } = memoryRepo({ u1: baseState() });
    const svc = service(repo);
    const preview = await svc.preview('u1', TZ);
    const items = preview.proposal.items.map(({ taskId, plannedStart, plannedEnd }) => ({ taskId, plannedStart, plannedEnd }));
    const modified = items.map((i, n) => (n === 0 ? { ...i, plannedEnd: new Date(Date.parse(i.plannedEnd) + 60_000).toISOString() } : i));
    await expectAppError(svc.apply('u1', { proposalId: preview.proposal.id, items: modified }), 400, 'PROPOSAL_MODIFIED');
    await expect(svc.apply('u1', { proposalId: preview.proposal.id, items })).resolves.toMatchObject({ planVersion: 1 });
  });

  it('rejects a tampered or forged proposal', async () => {
    const { repo } = memoryRepo({ u1: baseState() });
    const svc = service(repo);
    const { proposal } = await svc.preview('u1', TZ);
    const [h, p, s] = proposal.id.split('.');
    const payload = JSON.parse(Buffer.from(p!, 'base64url').toString());
    const tampered = [h, Buffer.from(JSON.stringify({ ...payload, base: 7 })).toString('base64url'), s].join('.');
    await expectAppError(svc.apply('u1', { proposalId: tampered }), 400, 'PROPOSAL_INVALID');
    // A token signed with the raw JWT secret (e.g. a login token) is not a valid proposal.
    const forged = jwt.sign({ ...payload }, SECRET, { algorithm: 'HS256' });
    await expectAppError(svc.apply('u1', { proposalId: forged }), 400, 'PROPOSAL_INVALID');
  });

  it("rejects another user's proposal", async () => {
    const { repo } = memoryRepo({ u1: baseState(), u2: baseState() });
    const svc = service(repo);
    const { proposal } = await svc.preview('u1', TZ);
    await expectAppError(svc.apply('u2', { proposalId: proposal.id }), 403, 'PROPOSAL_NOT_OWNED');
  });

  it('rejects a stale proposal after tasks, availability or the plan changed', async () => {
    const { repo, states } = memoryRepo({ u1: baseState() });
    const svc = service(repo);

    let { proposal } = await svc.preview('u1', TZ);
    states.u1!.tasks[3]!.updatedAt = new Date('2026-12-01T05:59:00Z');
    await expectAppError(svc.apply('u1', { proposalId: proposal.id }), 409, 'PROPOSAL_STALE');

    ({ proposal } = await svc.preview('u1', TZ));
    states.u1!.dailyAvailableMinutes = 60;
    await expectAppError(svc.apply('u1', { proposalId: proposal.id }), 409, 'PROPOSAL_STALE');

    ({ proposal } = await svc.preview('u1', TZ));
    await svc.apply('u1', { proposalId: proposal.id });
    // Re-using the same proposal after a newer plan was accepted is stale.
    await expectAppError(svc.apply('u1', { proposalId: proposal.id }), 409, 'PROPOSAL_STALE');
  });

  it('rejects an expired proposal', async () => {
    const { repo } = memoryRepo({ u1: baseState() });
    const svc = service(repo);
    const { proposal } = await svc.preview('u1', TZ);
    clock = new Date(NOW.getTime() + 16 * 60_000);
    await expectAppError(svc.apply('u1', { proposalId: proposal.id }), 409, 'PROPOSAL_EXPIRED');
  });

  it('rejects an empty plan', async () => {
    const { repo } = memoryRepo({ u1: { dailyAvailableMinutes: 240, latestPlanVersion: 0, tasks: [] } });
    const svc = service(repo);
    const { proposal } = await svc.preview('u1', TZ);
    await expectAppError(svc.apply('u1', { proposalId: proposal.id }), 422, 'EMPTY_PLAN');
  });
});

describe('planner current (unit)', () => {
  it('returns a documented empty state, then the latest accepted plan', async () => {
    const { repo } = memoryRepo({ u1: baseState() });
    const svc = service(repo);
    expect(await svc.current('u1')).toEqual({ planVersion: null, acceptedAt: null, dailyAvailableMinutes: 120, items: [] });
    const { proposal } = await svc.preview('u1', TZ);
    await svc.apply('u1', { proposalId: proposal.id });
    const current = await svc.current('u1');
    expect(current.planVersion).toBe(1);
    expect(current.items.length).toBe(proposal.items.length);
    expect(current.items[0]!.task.title).toBeTypeOf('string');
  });
});

describe('assertPlanItemsValid (defence in depth)', () => {
  const state: PlannerState = { dailyAvailableMinutes: 60, latestPlanVersion: 0, tasks: [task('a'), task('b'), task('c', { status: 'DONE' })] };
  const item = (taskId: string, start: string, end: string): NewPlanItem => ({
    taskId,
    plannedStart: new Date(start),
    plannedEnd: new Date(end),
  });

  it('rejects overlapping blocks', () => {
    expect(() =>
      assertPlanItemsValid([item('a', '2026-12-01T06:00:00Z', '2026-12-01T06:30:00Z'), item('b', '2026-12-01T06:20:00Z', '2026-12-01T06:40:00Z')], state, TZ),
    ).toThrow(expect.objectContaining({ code: 'OVERLAPPING_TIME_BLOCKS' }));
  });

  it('rejects a day above the available minutes', () => {
    expect(() =>
      assertPlanItemsValid([item('a', '2026-12-01T06:00:00Z', '2026-12-01T06:40:00Z'), item('b', '2026-12-01T07:00:00Z', '2026-12-01T07:30:00Z')], state, TZ),
    ).toThrow(expect.objectContaining({ code: 'DAILY_LIMIT_EXCEEDED' }));
  });

  it('rejects unknown or completed tasks', () => {
    expect(() => assertPlanItemsValid([item('zzz', '2026-12-01T06:00:00Z', '2026-12-01T06:30:00Z')], state, TZ)).toThrow(
      expect.objectContaining({ code: 'PROPOSAL_STALE' }),
    );
    expect(() => assertPlanItemsValid([item('c', '2026-12-01T06:00:00Z', '2026-12-01T06:30:00Z')], state, TZ)).toThrow(
      expect.objectContaining({ code: 'PROPOSAL_STALE' }),
    );
  });
});

describe('AI advisor fallback (unit)', () => {
  const failing: PlanAdvisorProvider = { name: 'failing', advise: async () => Promise.reject(new Error('boom')) };
  const slow: PlanAdvisorProvider = { name: 'slow', advise: () => new Promise(() => undefined) };
  const fake: PlanAdvisorProvider = { name: 'fake-llm', advise: async () => ({ summary: 'AI text', recommendations: ['r1'] }) };

  it('falls back without breaking scheduling when the provider fails or times out', async () => {
    for (const [provider, reason] of [[failing, 'PROVIDER_ERROR'], [slow, 'PROVIDER_TIMEOUT']] as const) {
      const { repo } = memoryRepo({ u1: baseState() });
      const res = await service(repo, provider).preview('u1', TZ);
      expect(res.proposal.items.length).toBeGreaterThan(0);
      expect(res.advice).toMatchObject({ source: 'DETERMINISTIC_FALLBACK', aiGenerated: false, fallbackReason: reason });
    }
  });

  it('labels provider output as AI-generated only when a provider actually answered', async () => {
    const { repo } = memoryRepo({ u1: baseState() });
    const res = await service(repo, fake).preview('u1', TZ);
    expect(res.advice).toEqual({ source: 'AI_PROVIDER', aiGenerated: true, provider: 'fake-llm', summary: 'AI text', recommendations: ['r1'] });
  });

  it('deterministic advice never claims to be AI', () => {
    const advice = deterministicAdvice({
      result: { scheduledTasks: [], unschedulableTasks: [], summary: { scheduledCount: 0, atRiskCount: 0, lateCount: 0, unschedulableCount: 0, capacityShortfallMinutes: 0 } } as never,
      dailyAvailableMinutes: 240,
      tasksMissingEstimate: [],
    });
    expect(advice.aiGenerated).toBe(false);
  });
});
