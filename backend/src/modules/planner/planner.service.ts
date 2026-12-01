/**
 * BE-005 planner service: preview / apply / current.
 *
 * Reuses the BE-004 engine `generateSchedule()` unchanged. The engine is the
 * single source of truth: apply re-runs it on current data and never trusts a
 * schedule computed or edited by the client.
 */
import { AppError } from '../../shared/errors.js';
import type { PlanAdvice, PlanAdvisor } from './advisor.js';
import type { NewPlanItem, PlannerRepository, PlannerState, StoredPlanItem } from './planner.repository.js';
import { generateSchedule } from './scheduling-engine.js';
import type { PlannerInput, PlannerResult } from './planner.types.js';
import { signProposal, sha256, verifyProposal } from './proposal-token.js';
import { formatLocalDate, toLocalDate } from './time-zone.js';

const MINUTE_MS = 60_000;
const ENGINE_TITLE_MAX = 500;

export interface ProposalItem {
  taskId: string;
  plannedStart: string;
  plannedEnd: string;
  minutes: number;
}

export interface PreviewResponse {
  proposal: {
    /** Opaque, signed proposal ID. Send it back to /apply unchanged. */
    id: string;
    expiresAt: string;
    generatedAt: string;
    timeZone: string;
    basePlanVersion: number;
    dailyAvailableMinutes: number;
    items: ProposalItem[];
  };
  schedule: PlannerResult;
  tasksMissingEstimate: { taskId: string; title: string }[];
  advice: PlanAdvice;
}

export interface AcceptedPlanResponse {
  planVersion: number | null;
  acceptedAt: string | null;
  dailyAvailableMinutes: number;
  items: {
    id: string;
    taskId: string;
    plannedStart: string;
    plannedEnd: string;
    minutes: number;
    deadlineRisk: 'ON_TRACK' | 'LATE';
    task: {
      title: string;
      parentTaskId: string | null;
      deadline: string;
      estimatedMinutes: number | null;
      priority: string;
      status: string;
    };
  }[];
}

interface Computed {
  result: PlannerResult;
  items: NewPlanItem[];
  tasksMissingEstimate: { taskId: string; title: string }[];
}

/** Everything that, if changed, must invalidate a preview. */
function fingerprint(state: PlannerState): string {
  return sha256({
    dailyAvailableMinutes: state.dailyAvailableMinutes,
    latestPlanVersion: state.latestPlanVersion,
    tasks: [...state.tasks]
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
      .map((t) => [
        t.id,
        t.parentTaskId,
        t.status,
        t.priority,
        t.estimatedMinutes,
        t.deadline.toISOString(),
        t.updatedAt.toISOString(),
      ]),
  });
}

function itemsHash(items: NewPlanItem[]): string {
  return sha256(items.map((i) => [i.taskId, i.plannedStart.toISOString(), i.plannedEnd.toISOString()]));
}

/** Maps stored tasks to the engine contract without inventing or altering any data. */
function compute(state: PlannerState, now: Date, timeZone: string): Computed {
  const parentIds = new Set(state.tasks.map((t) => t.parentTaskId).filter((id): id is string => id !== null));
  const tasksMissingEstimate: Computed['tasksMissingEstimate'] = [];
  const tasks: PlannerInput['tasks'] = [];

  for (const task of state.tasks) {
    let estimatedMinutes = task.estimatedMinutes;
    if (estimatedMinutes === null) {
      if (parentIds.has(task.id)) {
        // A main task with subtasks is never scheduled itself (the engine excludes
        // it as PARENT_TASK_HAS_SUBTASKS); its subtasks carry the work. The engine
        // still needs a positive number, which is never used for scheduling.
        estimatedMinutes = 1;
      } else {
        if (task.status !== 'DONE') tasksMissingEstimate.push({ taskId: task.id, title: task.title });
        continue;
      }
    }
    tasks.push({
      id: task.id,
      parentTaskId: task.parentTaskId,
      title: task.title.slice(0, ENGINE_TITLE_MAX),
      status: task.status,
      priority: task.priority,
      estimatedMinutes,
      deadline: task.deadline,
    });
  }

  const result = generateSchedule({
    now,
    timeZone,
    dailyAvailableMinutes: state.dailyAvailableMinutes,
    tasks,
  });

  const items: NewPlanItem[] = result.scheduledTasks.flatMap((t) =>
    t.slots.map((slot) => ({ taskId: t.taskId, plannedStart: new Date(slot.start), plannedEnd: new Date(slot.end) })),
  );
  return { result, items, tasksMissingEstimate };
}

/**
 * Independent safety checks on the items about to be persisted (defence in
 * depth, on top of the engine's own guarantees).
 */
export function assertPlanItemsValid(items: NewPlanItem[], state: PlannerState, timeZone: string): void {
  if (items.length === 0) {
    throw new AppError(422, 'EMPTY_PLAN', 'There is nothing to schedule in this plan.');
  }
  const tasks = new Map(state.tasks.map((t) => [t.id, t]));
  const parents = new Set(state.tasks.map((t) => t.parentTaskId).filter(Boolean));
  const perDay = new Map<string, number>();
  const sorted = [...items].sort((a, b) => a.plannedStart.getTime() - b.plannedStart.getTime());

  sorted.forEach((item, index) => {
    const task = tasks.get(item.taskId);
    if (!task || task.status === 'DONE' || parents.has(task.id)) {
      throw new AppError(409, 'PROPOSAL_STALE', 'The plan references a task that can no longer be scheduled.');
    }
    if (item.plannedEnd.getTime() <= item.plannedStart.getTime()) {
      throw new AppError(422, 'INVALID_TIME_BLOCK', 'A planned time block ends before it starts.');
    }
    const previous = sorted[index - 1];
    if (previous && item.plannedStart.getTime() < previous.plannedEnd.getTime()) {
      throw new AppError(422, 'OVERLAPPING_TIME_BLOCKS', 'The plan contains overlapping time blocks.');
    }
    const day = formatLocalDate(toLocalDate(item.plannedStart.getTime(), timeZone));
    const minutes = (item.plannedEnd.getTime() - item.plannedStart.getTime()) / MINUTE_MS;
    perDay.set(day, (perDay.get(day) ?? 0) + minutes);
    if ((perDay.get(day) ?? 0) > state.dailyAvailableMinutes) {
      throw new AppError(422, 'DAILY_LIMIT_EXCEEDED', `The plan exceeds the daily available minutes on ${day}.`);
    }
  });
}

function toProposalItems(items: NewPlanItem[]): ProposalItem[] {
  return items.map((i) => ({
    taskId: i.taskId,
    plannedStart: i.plannedStart.toISOString(),
    plannedEnd: i.plannedEnd.toISOString(),
    minutes: Math.round((i.plannedEnd.getTime() - i.plannedStart.getTime()) / MINUTE_MS),
  }));
}

function toAcceptedPlan(
  plan: { planVersion: number; items: StoredPlanItem[] } | null,
  dailyAvailableMinutes: number,
): AcceptedPlanResponse {
  if (!plan || plan.items.length === 0) {
    return { planVersion: null, acceptedAt: null, dailyAvailableMinutes, items: [] };
  }
  const acceptedAt = plan.items.reduce((min, i) => (i.createdAt < min ? i.createdAt : min), plan.items[0]!.createdAt);
  return {
    planVersion: plan.planVersion,
    acceptedAt: acceptedAt.toISOString(),
    dailyAvailableMinutes,
    items: plan.items.map((i) => ({
      id: i.id,
      taskId: i.taskId,
      plannedStart: i.plannedStart.toISOString(),
      plannedEnd: i.plannedEnd.toISOString(),
      minutes: Math.round((i.plannedEnd.getTime() - i.plannedStart.getTime()) / MINUTE_MS),
      deadlineRisk: i.plannedEnd.getTime() > i.task.deadline.getTime() ? 'LATE' : 'ON_TRACK',
      task: {
        title: i.task.title,
        parentTaskId: i.task.parentTaskId,
        deadline: i.task.deadline.toISOString(),
        estimatedMinutes: i.task.estimatedMinutes,
        priority: i.task.priority,
        status: i.task.status,
      },
    })),
  };
}

export interface PlannerServiceDeps {
  repository: PlannerRepository;
  advisor: PlanAdvisor;
  /** Injected clock (tests); defaults to the system clock. */
  clock?: () => Date;
}

export function createPlannerService({ repository, advisor, clock = () => new Date() }: PlannerServiceDeps) {
  async function requireState(userId: string): Promise<PlannerState> {
    const state = await repository.loadState(userId);
    if (!state) throw new AppError(401, 'UNAUTHORIZED', 'Authentication is required');
    return state;
  }

  /** Returns the latest accepted plan; never generates a new one. */
  async function current(userId: string): Promise<AcceptedPlanResponse> {
    const state = await requireState(userId);
    const plan = await repository.findLatestPlan(userId);
    return toAcceptedPlan(plan, state.dailyAvailableMinutes);
  }

  return {
    /** Read-only: never writes tasks, deadlines, statuses or plans. */
    async preview(userId: string, timeZone: string): Promise<PreviewResponse> {
      const state = await requireState(userId);
      const now = clock();
      const { result, items, tasksMissingEstimate } = compute(state, now, timeZone);
      const { token, expiresAt } = signProposal(
        {
          sub: userId,
          now: now.toISOString(),
          timeZone,
          base: state.latestPlanVersion,
          fp: fingerprint(state),
          ph: itemsHash(items),
        },
        Math.floor(now.getTime() / 1000),
      );
      const advice = await advisor.advise({
        result,
        dailyAvailableMinutes: state.dailyAvailableMinutes,
        tasksMissingEstimate,
      });
      return {
        proposal: {
          id: token,
          expiresAt,
          generatedAt: now.toISOString(),
          timeZone,
          basePlanVersion: state.latestPlanVersion,
          dailyAvailableMinutes: state.dailyAvailableMinutes,
          items: toProposalItems(items),
        },
        schedule: result,
        tasksMissingEstimate,
        advice,
      };
    },

    /**
     * Accepts a previously previewed plan. The proposal must be unmodified,
     * unexpired, owned by the user, and still reproduce exactly on current data.
     */
    async apply(
      userId: string,
      body: { proposalId: string; items?: { taskId: string; plannedStart: string; plannedEnd: string }[] },
    ): Promise<AcceptedPlanResponse> {
      const claims = verifyProposal(body.proposalId, userId, Math.floor(clock().getTime() / 1000));

      await repository.applyPlan(userId, (state) => {
        if (state.latestPlanVersion !== claims.base || fingerprint(state) !== claims.fp) {
          throw new AppError(409, 'PROPOSAL_STALE', 'Your tasks or availability changed after this preview. Generate a new preview.');
        }
        const { items } = compute(state, new Date(claims.now), claims.timeZone);
        if (itemsHash(items) !== claims.ph) {
          throw new AppError(409, 'PROPOSAL_STALE', 'The plan no longer matches your current data. Generate a new preview.');
        }
        if (body.items !== undefined) {
          const sent = body.items.map((i) => [i.taskId, new Date(i.plannedStart).toISOString(), new Date(i.plannedEnd).toISOString()]);
          const expected = items.map((i) => [i.taskId, i.plannedStart.toISOString(), i.plannedEnd.toISOString()]);
          if (JSON.stringify(sent) !== JSON.stringify(expected)) {
            throw new AppError(400, 'PROPOSAL_MODIFIED', 'The submitted plan differs from the previewed plan.');
          }
        }
        assertPlanItemsValid(items, state, claims.timeZone);
        return items;
      });

      return current(userId);
    },

    current,
  };
}

export type PlannerService = ReturnType<typeof createPlannerService>;
