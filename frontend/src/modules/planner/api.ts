import { request } from '../../shared/api/client';
import {
  fromAccepted,
  fromPreview,
  type AcceptedPlanResponse,
  type PreviewResponse,
} from './mappers';
import type { Plan } from './types';

const userTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export const plannerApi = {
  /** Stored daily availability (BE-006). */
  availability: async () =>
    (
      await request<{ dailyAvailableMinutes: number }>(
        '/api/users/me/availability',
      )
    ).dailyAvailableMinutes,
  /**
   * Saves the chosen daily availability (BE-006), then asks the backend for a
   * preview in the browser's time zone. The backend reads tasks and
   * availability from PostgreSQL; nothing is accepted or stored by a preview.
   */
  preview: async (availableDailyMinutes: number): Promise<Plan> => {
    await request('/api/users/me/availability', {
      method: 'PATCH',
      body: JSON.stringify({ dailyAvailableMinutes: availableDailyMinutes }),
    });
    return fromPreview(
      await request<PreviewResponse>('/api/planner/preview', {
        method: 'POST',
        body: JSON.stringify({ timeZone: userTimeZone() }),
      }),
    );
  },
  /** Explicit acceptance of the previewed (signed) proposal. */
  apply: async (planId: string): Promise<Plan> => {
    const plan = fromAccepted(
      await request<AcceptedPlanResponse>('/api/planner/apply', {
        method: 'POST',
        body: JSON.stringify({ proposalId: planId, confirm: true }),
      }),
    );
    if (!plan) throw new Error('The plan was not accepted.');
    return plan;
  },
  current: async (): Promise<Plan | null> =>
    fromAccepted(await request<AcceptedPlanResponse>('/api/planner/current')),
};
