import { request } from '../../shared/api/client';
import type { Plan } from './types';

export const plannerApi = {
  preview: (availableDailyMinutes: number) =>
    request<Plan>('/api/planner/preview', {
      method: 'POST',
      body: JSON.stringify({ availableDailyMinutes }),
    }),
  apply: (planId: string) =>
    request<Plan>('/api/planner/apply', {
      method: 'POST',
      body: JSON.stringify({ planId }),
    }),
  current: () => request<Plan | null>('/api/planner/current'),
};
