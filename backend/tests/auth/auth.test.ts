import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

vi.mock('../../src/prisma.js', () => ({ prisma: { user: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() } } }));
import { prisma } from '../../src/prisma.js';
import { createApp } from '../../src/app.js';
import { loginLimiter } from '../../src/modules/auth/auth.routes.js';
import { API_PREFIX } from '../../src/routes/route-module.js';

const secret = 'a-long-test-secret-with-at-least-32-characters';
const app = createApp();
const user = { id: 'user-1', name: 'Demo', email: 'demo@example.com', dailyAvailableMinutes: 480, createdAt: new Date(), updatedAt: new Date() };
const find = vi.mocked(prisma.user.findUnique);
const create = vi.mocked(prisma.user.create);

beforeEach(() => {
  vi.resetAllMocks();
  process.env.JWT_SECRET = secret;
  loginLimiter.resetKey('::/56');
  loginLimiter.resetKey('::1/128');
  loginLimiter.resetKey('::1');
  loginLimiter.resetKey('::ffff:127.0.0.1');
  loginLimiter.resetKey('127.0.0.1');
});

describe('BE-002 authentication routes', () => {
  it('registers an account without returning a password hash', async () => {
    find.mockResolvedValueOnce(null as never);
    create.mockResolvedValueOnce({ ...user, dailyAvailableMinutes: 240 } as never);
    const response = await request(app).post(`${API_PREFIX}/auth/register`).send({ name: 'Demo', email: ' DEMO@example.com ', password: 'password123' });
    expect(response.status).toBe(201);
    expect(response.body.dailyAvailableMinutes).toBe(240);
    expect(response.body).not.toHaveProperty('passwordHash');
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ email: 'demo@example.com', dailyAvailableMinutes: 240 }) }));
  });

  it.each([1, 1440])('accepts registration availability %i', async (dailyAvailableMinutes) => {
    find.mockResolvedValueOnce(null as never);
    create.mockResolvedValueOnce({ ...user, dailyAvailableMinutes } as never);
    const response = await request(app).post(`${API_PREFIX}/auth/register`).send({ name: 'Demo', email: user.email, password: 'password123', dailyAvailableMinutes });
    expect(response.status).toBe(201);
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ dailyAvailableMinutes }) }));
  });

  it.each([0, -1, 1441, 1.5, '180'])('rejects invalid registration availability %s', async (dailyAvailableMinutes) => {
    const response = await request(app).post(`${API_PREFIX}/auth/register`).send({ name: 'Demo', email: user.email, password: 'password123', dailyAvailableMinutes });
    expect(response.status).toBe(400);
    expect(create).not.toHaveBeenCalled();
  });

  it('returns the authenticated user from a valid JWT', async () => {
    const token = jwt.sign({}, secret, { subject: user.id, expiresIn: 3600 });
    find.mockResolvedValueOnce(user as never);
    const response = await request(app).get(`${API_PREFIX}/auth/me`).set('Authorization', `Bearer ${token}`);
    expect(response.status).toBe(200);
    expect(response.body.user).not.toHaveProperty('passwordHash');
  });

  it('uses the shared error envelope for invalid credentials', async () => {
    find.mockResolvedValueOnce(null as never);
    const response = await request(app).post(`${API_PREFIX}/auth/login`).send({ email: user.email, password: 'password123' });
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('INVALID_CREDENTIALS');
  });
});
