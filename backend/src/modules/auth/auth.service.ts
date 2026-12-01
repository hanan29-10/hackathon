import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import { prisma } from '../../prisma.js';
import type { z } from 'zod';
import type { registerSchema } from './auth.schema.js';

export const publicUserSelect = {
  id: true,
  name: true,
  email: true,
  dailyAvailableMinutes: true,
  createdAt: true,
  updatedAt: true,
} as const;

/** Exported so other modules derive keys from the one approved secret instead of re-reading it. */
export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32 || secret === 'replace-with-a-random-secret-at-least-32-characters-long') {
    throw new Error('JWT_SECRET must be a secure secret of at least 32 characters');
  }
  return secret;
}

export async function register(input: z.infer<typeof registerSchema>) {
  if (await prisma.user.findUnique({ where: { email: input.email } })) return null;
  const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });
  return prisma.user.create({
    data: {
      name: input.name,
      email: input.email,
      passwordHash,
      dailyAvailableMinutes: input.dailyAvailableMinutes ?? 240,
    },
    select: publicUserSelect,
  });
}

export async function login(email: string, password: string) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !(await argon2.verify(user.passwordHash, password))) return null;
  const { passwordHash: _passwordHash, ...publicUser } = user;
  return {
    accessToken: jwt.sign({}, getJwtSecret(), { algorithm: 'HS256', expiresIn: 3600, subject: user.id }),
    user: publicUser,
  };
}

export function verifyAccessToken(token: string): string | null {
  try {
    const payload = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] });
    if (typeof payload === 'string' || typeof payload.sub !== 'string' || !payload.sub) return null;
    return payload.sub;
  } catch {
    return null;
  }
}
