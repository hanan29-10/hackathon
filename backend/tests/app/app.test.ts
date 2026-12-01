import { Router } from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createApp } from '../../src/app.js';
import { loadEnv } from '../../src/config/env.js';
import type { RouteModule } from '../../src/routes/route-module.js';
import { AppError } from '../../src/shared/errors.js';

function testModule(): RouteModule {
  const router = Router();
  router.get('/ok', (_req, res) => {
    res.json({ ok: true });
  });
  router.get('/app-error', () => {
    throw new AppError(409, 'CONFLICT', 'Already exists', { field: 'title' });
  });
  router.post('/zod', (req, res) => {
    const body = z.object({ name: z.string().min(1) }).parse(req.body);
    res.json(body);
  });
  // Express 5 forwards rejected promises to the error handler automatically.
  router.get('/async-crash', async () => {
    await Promise.resolve();
    throw new Error('database exploded: secret-connection-string');
  });
  return { name: 'test', basePath: '/test', router };
}

const app = createApp({ corsOrigins: ['http://localhost:5173'], routeModules: [testModule()] });

describe('app bootstrap', () => {
  it('GET /health returns ok', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'ok', service: 'taskflow-api' });
    expect(typeof res.body.uptimeSeconds).toBe('number');
  });

  it('sets Helmet security headers and hides x-powered-by', async () => {
    const res = await request(app).get('/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toBeDefined();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('allows configured CORS origins and rejects others', async () => {
    const allowed = await request(app).get('/health').set('Origin', 'http://localhost:5173');
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    const denied = await request(app).get('/health').set('Origin', 'https://evil.example');
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('answers CORS preflight requests', async () => {
    const res = await request(app)
      .options('/api/test/zod')
      .set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'POST');
    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-methods']).toContain('POST');
  });

  it('mounts route modules under /api', async () => {
    const res = await request(app).get('/api/test/ok');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it('rejects duplicate route modules at startup', () => {
    expect(() => createApp({ routeModules: [testModule(), testModule()] })).toThrow(/Duplicate route module/);
  });
});

describe('central error handler', () => {
  it('returns 404 envelope for unknown routes', async () => {
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Route GET /api/nope not found' } });
  });

  it('maps AppError to its status, code and details', async () => {
    const res = await request(app).get('/api/test/app-error');
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: { code: 'CONFLICT', message: 'Already exists', details: { field: 'title' } } });
  });

  it('maps ZodError to 400 VALIDATION_ERROR with field paths', async () => {
    const res = await request(app).post('/api/test/zod').send({ name: '' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details[0].path).toBe('name');
  });

  it('maps malformed JSON to 400 INVALID_JSON', async () => {
    const res = await request(app).post('/api/test/zod').set('Content-Type', 'application/json').send('{"name":');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });

  it('hides internal error details by default (async errors included)', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const res = await request(app).get('/api/test/async-crash');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' } });
    expect(JSON.stringify(res.body)).not.toContain('secret');
    spy.mockRestore();
  });
});

describe('env config', () => {
  it('applies defaults and parses CORS origins', () => {
    const env = loadEnv({
      CORS_ORIGINS: 'http://a.test, http://b.test',
      DATABASE_URL: 'postgresql://user:password@localhost:5432/taskflow_test',
      JWT_SECRET: 'a-long-test-secret-with-at-least-32-characters',
    });
    expect(env).toEqual({
      NODE_ENV: 'development',
      PORT: 3000,
      CORS_ORIGINS: ['http://a.test', 'http://b.test'],
      DATABASE_URL: 'postgresql://user:password@localhost:5432/taskflow_test',
      JWT_SECRET: 'a-long-test-secret-with-at-least-32-characters',
    });
  });

  it('fails fast on invalid configuration', () => {
    expect(() => loadEnv({ PORT: 'not-a-port', DATABASE_URL: 'postgresql://user:password@localhost:5432/taskflow_test', JWT_SECRET: 'a-long-test-secret-with-at-least-32-characters' })).toThrow(/Invalid environment configuration/);
  });
});
