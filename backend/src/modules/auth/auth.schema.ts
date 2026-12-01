import { z } from 'zod';

const email = z.string().trim().toLowerCase().email();

export const registerSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email,
  password: z.string().min(8).max(128),
  dailyAvailableMinutes: z.number().int().min(1).max(1440).optional(),
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1).max(128),
});
