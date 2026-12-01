import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

vi.mock('../../src/prisma.js', () => ({ prisma: { user: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() } } }));
import { prisma } from '../../src/prisma.js';
import { createApp } from '../../src/app.js';
import { API_PREFIX } from '../../src/routes/route-module.js';

const secret = 'a-long-test-secret-with-at-least-32-characters';
const app = createApp();
const find = vi.mocked(prisma.user.findUnique);
const update = vi.mocked(prisma.user.update);
const token = (userId: string) => jwt.sign({}, secret, { subject: userId, expiresIn: 3600 });

beforeEach(() => { vi.resetAllMocks(); process.env.JWT_SECRET = secret; });

describe('BE-006 availability routes', () => {
  it('reads only the authenticated user availability', async () => {
    find.mockResolvedValueOnce({ dailyAvailableMinutes: 480 } as never);
    const response = await request(app).get(`${API_PREFIX}/users/me/availability`).set('Authorization', `Bearer ${token('user-a')}`);
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ dailyAvailableMinutes: 480 });
    expect(find).toHaveBeenCalledWith({ where: { id: 'user-a' }, select: { dailyAvailableMinutes: true } });
  });

  it('updates only the authenticated user and enforces BE-006 bounds', async () => {
    update.mockResolvedValueOnce({ dailyAvailableMinutes: 180 } as never);
    const response = await request(app).patch(`${API_PREFIX}/users/me/availability`).set('Authorization', `Bearer ${token('user-a')}`).send({ dailyAvailableMinutes: 180 });
    expect(response.status).toBe(200);
    expect(update).toHaveBeenCalledWith({ where: { id: 'user-a' }, data: { dailyAvailableMinutes: 180 }, select: { dailyAvailableMinutes: true } });
    const invalid = await request(app).patch(`${API_PREFIX}/users/me/availability`).set('Authorization', `Bearer ${token('user-a')}`).send({ dailyAvailableMinutes: 0 });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects missing or invalid tokens', async () => {
    for (const method of ['get', 'patch'] as const) {
      expect((await request(app)[method](`${API_PREFIX}/users/me/availability`)).status).toBe(401);
      expect((await request(app)[method](`${API_PREFIX}/users/me/availability`).set('Authorization', 'Bearer invalid')).status).toBe(401);
    }
  });

  it.each([1, 1440])('accepts availability boundary %i', async (dailyAvailableMinutes) => {
    update.mockResolvedValueOnce({ dailyAvailableMinutes } as never);
    const response = await request(app).patch(`${API_PREFIX}/users/me/availability`).set('Authorization', `Bearer ${token('user-a')}`).send({ dailyAvailableMinutes });
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ dailyAvailableMinutes });
  });

  it.each([0, -1, 1441, 1.5, '180'])('rejects invalid availability %s', async (dailyAvailableMinutes) => {
    const response = await request(app).patch(`${API_PREFIX}/users/me/availability`).set('Authorization', `Bearer ${token('user-a')}`).send({ dailyAvailableMinutes });
    expect(response.status).toBe(400);
    expect(update).not.toHaveBeenCalled();
  });

  it('rejects attempts to select another user', async () => {
    const response = await request(app).patch(`${API_PREFIX}/users/me/availability`).set('Authorization', `Bearer ${token('user-a')}`).send({ userId: 'user-b', dailyAvailableMinutes: 180 });
    expect(response.status).toBe(400);
    expect(update).not.toHaveBeenCalled();
  });
});
