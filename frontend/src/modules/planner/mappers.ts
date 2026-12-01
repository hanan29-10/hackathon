import type { Plan, PlanItem } from './types';

/** Subset of the BE-005 preview response used by the UI. */
export interface PreviewResponse {
  proposal: { id: string; dailyAvailableMinutes: number };
  schedule: {
    scheduledTasks: {
      taskId: string;
      riskStatus: 'ON_TRACK' | 'AT_RISK' | 'LATE' | 'NO_DEADLINE';
      reasons: { code: string; message: string }[];
      slots: { start: string; end: string }[];
    }[];
    unschedulableTasks: {
      taskId: string;
      reasons: { code: string; message: string }[];
    }[];
  };
  tasksMissingEstimate: { taskId: string; title: string }[];
  advice: { aiGenerated: boolean; summary: string; recommendations: string[] };
}

/** BE-005 accepted plan (apply and current). `planVersion` is null when none exists. */
export interface AcceptedPlanResponse {
  planVersion: number | null;
  dailyAvailableMinutes: number;
  items: {
    taskId: string;
    plannedStart: string;
    plannedEnd: string;
    deadlineRisk: 'ON_TRACK' | 'LATE';
  }[];
}

const join = (reasons: { message: string }[]) =>
  reasons.map((r) => r.message).join(' ');

export function fromPreview(res: PreviewResponse): Plan {
  const items: PlanItem[] = res.schedule.scheduledTasks.flatMap((task) =>
    task.slots.map((slot) => ({
      taskId: task.taskId,
      start: slot.start,
      end: slot.end,
      risk:
        task.riskStatus === 'LATE' || task.riskStatus === 'AT_RISK'
          ? 'HIGH'
          : 'LOW',
      explanation: join(task.reasons),
    })),
  );
  return {
    // The signed proposal ID is what /apply needs; it is opaque to the UI.
    id: res.proposal.id,
    items,
    unschedulable: [
      ...res.schedule.unschedulableTasks.map((task) => ({
        taskId: task.taskId,
        reason: join(task.reasons),
      })),
      ...res.tasksMissingEstimate.map((task) => ({
        taskId: task.taskId,
        reason: 'Add an estimated duration so this task can be planned.',
      })),
    ],
    explanation: [res.advice.summary, ...res.advice.recommendations].join(' '),
    availableDailyMinutes: res.proposal.dailyAvailableMinutes,
  };
}

export function fromAccepted(res: AcceptedPlanResponse): Plan | null {
  if (res.planVersion === null) return null;
  return {
    id: `plan-v${res.planVersion}`,
    items: res.items.map((item) => ({
      taskId: item.taskId,
      start: item.plannedStart,
      end: item.plannedEnd,
      risk: item.deadlineRisk === 'LATE' ? 'HIGH' : 'LOW',
      explanation:
        item.deadlineRisk === 'LATE'
          ? 'Accepted with a known deadline conflict: this session ends after the deadline.'
          : 'Accepted work session.',
    })),
    unschedulable: [],
    explanation: `Accepted plan version ${res.planVersion}.`,
    availableDailyMinutes: res.dailyAvailableMinutes,
  };
}
