import { z } from 'zod';

export const availabilitySchema = z.object({
  dailyAvailableMinutes: z.number().int().min(1).max(1440),
}).strict();
