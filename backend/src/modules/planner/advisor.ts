/**
 * AI Advisor layer (BE-005), isolated from scheduling.
 *
 * The deterministic engine stays authoritative: the advisor only receives the
 * finished PlannerResult for the requesting user and returns text. It cannot
 * change deadlines, apply plans, or read any other data.
 *
 * No AI provider/model is approved in this repository yet, so the default is
 * the deterministic fallback, which is clearly labelled `aiGenerated: false`.
 * A future approved provider implements `PlanAdvisorProvider` and is injected
 * server-side (API keys via environment variables, never sent to clients).
 * Any provider failure or timeout falls back without affecting scheduling.
 */
import type { PlannerResult } from './planner.types.js';

export interface AdvisorContext {
  result: PlannerResult;
  dailyAvailableMinutes: number;
  tasksMissingEstimate: { taskId: string; title: string }[];
}

export interface PlanAdvice {
  source: 'DETERMINISTIC_FALLBACK' | 'AI_PROVIDER';
  /** True only when text was produced by an approved AI provider. */
  aiGenerated: boolean;
  provider: string | null;
  summary: string;
  recommendations: string[];
  /** Why the fallback was used, when a provider was configured but failed. */
  fallbackReason?: string;
}

export interface PlanAdvisorProvider {
  readonly name: string;
  advise(context: AdvisorContext, signal: AbortSignal): Promise<{ summary: string; recommendations: string[] }>;
}

export interface PlanAdvisor {
  advise(context: AdvisorContext): Promise<PlanAdvice>;
}

const quote = (title: string | null, id: string) => `"${title ?? id}"`;

/** Rule-based explanation built only from the engine's reason codes. Not AI output. */
export function deterministicAdvice(context: AdvisorContext): PlanAdvice {
  const { result, tasksMissingEstimate, dailyAvailableMinutes } = context;
  const { summary } = result;
  const days = new Set(result.scheduledTasks.flatMap((t) => t.slots.map((s) => s.localDate))).size;

  const parts = [
    `${summary.scheduledCount} task(s) scheduled across ${days} working day(s) with ${dailyAvailableMinutes} min available per day.`,
  ];
  if (summary.atRiskCount) parts.push(`${summary.atRiskCount} finish close to their deadline.`);
  if (summary.lateCount) parts.push(`${summary.lateCount} cannot meet their deadline.`);
  if (summary.unschedulableCount) parts.push(`${summary.unschedulableCount} could not be scheduled.`);
  parts.push('Order: earliest deadline first, then priority. Deadlines are never changed.');

  const recommendations: string[] = [];
  for (const task of result.scheduledTasks) {
    if (task.riskStatus === 'LATE') {
      recommendations.push(
        `${quote(task.title, task.taskId)} is projected to finish ${-(task.slackMinutes ?? 0)} min after its deadline. Consider reducing its scope, increasing daily availability, or agreeing a new deadline.`,
      );
    } else if (task.riskStatus === 'AT_RISK') {
      recommendations.push(
        `${quote(task.title, task.taskId)} has only ${task.slackMinutes} min of slack before its deadline. Start it as planned.`,
      );
    }
  }
  for (const task of result.unschedulableTasks) {
    recommendations.push(
      `${quote(task.title, task.taskId)} does not fit in the planning window. Free up time or split it into smaller subtasks.`,
    );
  }
  for (const task of tasksMissingEstimate) {
    recommendations.push(`Add an estimated duration to ${quote(task.title, task.taskId)} so it can be planned.`);
  }
  if (summary.capacityShortfallMinutes > 0) {
    recommendations.push(
      `Your remaining work exceeds the available time by ${summary.capacityShortfallMinutes} min. Raising daily availability or reducing scope would help.`,
    );
  }

  return {
    source: 'DETERMINISTIC_FALLBACK',
    aiGenerated: false,
    provider: null,
    summary: `Planner summary (rule-based, no AI model connected): ${parts.join(' ')}`,
    recommendations,
  };
}

export function createPlanAdvisor(options: { provider?: PlanAdvisorProvider | null; timeoutMs?: number } = {}): PlanAdvisor {
  const { provider = null, timeoutMs = 8_000 } = options;
  return {
    async advise(context) {
      if (!provider) return deterministicAdvice(context);
      const controller = new AbortController();
      let timer: NodeJS.Timeout | undefined;
      try {
        const timeout = new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            controller.abort();
            reject(new Error('timeout'));
          }, timeoutMs);
        });
        const text = await Promise.race([provider.advise(context, controller.signal), timeout]);
        return {
          source: 'AI_PROVIDER',
          aiGenerated: true,
          provider: provider.name,
          summary: String(text.summary),
          recommendations: Array.isArray(text.recommendations) ? text.recommendations.map(String) : [],
        };
      } catch (error) {
        return {
          ...deterministicAdvice(context),
          fallbackReason: error instanceof Error && error.message === 'timeout' ? 'PROVIDER_TIMEOUT' : 'PROVIDER_ERROR',
        };
      } finally {
        if (timer) clearTimeout(timer);
      }
    },
  };
}
