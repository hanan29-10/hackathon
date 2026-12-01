/**
 * Data access for the planner HTTP layer (BE-005). Uses only the approved
 * BE-001 models (User, Task, PlanItem); no new tables.
 */
import { AppError } from '../../shared/errors.js';
import type { PrismaClient, Prisma } from '../../generated/prisma/client.js';

export interface PlannerTaskRow {
  id: string;
  parentTaskId: string | null;
  title: string;
  deadline: Date;
  estimatedMinutes: number | null;
  priority: 'LOW' | 'MEDIUM' | 'HIGH';
  status: 'TODO' | 'IN_PROGRESS' | 'DONE';
  updatedAt: Date;
}

export interface PlannerState {
  dailyAvailableMinutes: number;
  tasks: PlannerTaskRow[];
  /** 0 when the user has never accepted a plan. */
  latestPlanVersion: number;
}

export interface NewPlanItem {
  taskId: string;
  plannedStart: Date;
  plannedEnd: Date;
}

export interface StoredPlanItem extends NewPlanItem {
  id: string;
  planVersion: number;
  createdAt: Date;
  task: Omit<PlannerTaskRow, 'id' | 'updatedAt'>;
}

export interface PlannerRepository {
  /** Null when the authenticated user no longer exists. */
  loadState(userId: string): Promise<PlannerState | null>;
  /**
   * Atomically re-reads the state, lets `decide` validate it and return the
   * items to store, then writes them all under the next planVersion.
   * Nothing is written if `decide` throws.
   */
  applyPlan(userId: string, decide: (state: PlannerState) => NewPlanItem[]): Promise<number>;
  /** Items of the latest accepted plan, or null if none exists. */
  findLatestPlan(userId: string): Promise<{ planVersion: number; items: StoredPlanItem[] } | null>;
}

type Db = PrismaClient | Prisma.TransactionClient;

const taskFields = {
  parentTaskId: true,
  title: true,
  deadline: true,
  estimatedMinutes: true,
  priority: true,
  status: true,
} as const;

async function loadState(db: Db, userId: string): Promise<PlannerState | null> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { dailyAvailableMinutes: true } });
  if (!user) return null;
  const [tasks, latest] = await Promise.all([
    db.task.findMany({
      where: { userId },
      select: { id: true, updatedAt: true, ...taskFields },
      orderBy: { id: 'asc' },
    }),
    db.planItem.aggregate({ where: { userId }, _max: { planVersion: true } }),
  ]);
  return {
    dailyAvailableMinutes: user.dailyAvailableMinutes,
    tasks: tasks as PlannerTaskRow[],
    latestPlanVersion: latest._max.planVersion ?? 0,
  };
}

/**
 * A concurrent writer won the Serializable transaction. Prisma reports this as
 * P2034, but with the pg driver adapter it can also surface as a
 * DriverAdapterError (`TransactionWriteConflict`, SQLSTATE 40001) or a
 * deadlock (40P01). All of them mean "retry with fresh data", never a 500.
 */
function isSerializationFailure(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const e = error as { code?: unknown; cause?: { kind?: unknown; originalCode?: unknown } };
  return (
    e.code === 'P2034' ||
    e.cause?.kind === 'TransactionWriteConflict' ||
    e.cause?.originalCode === '40001' ||
    e.cause?.originalCode === '40P01'
  );
}

export function createPrismaPlannerRepository(prisma: PrismaClient): PlannerRepository {
  return {
    loadState: (userId) => loadState(prisma, userId),

    async applyPlan(userId, decide) {
      try {
        return await prisma.$transaction(
          async (tx) => {
            const state = await loadState(tx, userId);
            if (!state) throw new AppError(401, 'UNAUTHORIZED', 'Authentication is required');
            const items = decide(state);
            const planVersion = state.latestPlanVersion + 1;
            await tx.planItem.createMany({
              data: items.map((item) => ({ ...item, userId, planVersion })),
            });
            return planVersion;
          },
          { isolationLevel: 'Serializable', timeout: 15_000 },
        );
      } catch (error) {
        if (isSerializationFailure(error)) {
          throw new AppError(409, 'PLAN_CONFLICT', 'Your tasks or plan changed while accepting. Generate a new preview.');
        }
        throw error;
      }
    },

    async findLatestPlan(userId) {
      const latest = await prisma.planItem.aggregate({ where: { userId }, _max: { planVersion: true } });
      const planVersion = latest._max.planVersion;
      if (planVersion === null) return null;
      const rows = await prisma.planItem.findMany({
        where: { userId, planVersion },
        orderBy: [{ plannedStart: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          taskId: true,
          plannedStart: true,
          plannedEnd: true,
          planVersion: true,
          createdAt: true,
          task: { select: taskFields },
        },
      });
      return { planVersion, items: rows as StoredPlanItem[] };
    },
  };
}
