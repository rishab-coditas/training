import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import { z } from 'zod';
import { pino } from 'pino';
import { createApp } from './app';
import { AppError, errorHandler } from './lib/errors';
import { fixedClock } from './lib/clock';

const logger = pino({ level: 'silent' });
const clock = fixedClock(new Date('2026-12-15T10:00:00Z'));

describe('health check', () => {
  it('200 with db ok', async () => {
    const app = createApp({ logger, clock, checkDb: async () => true, logRequests: false });
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', db: true, time: '2026-12-15T10:00:00.000Z' });
  });

  it('503 when the database is down', async () => {
    const app = createApp({
      logger,
      clock,
      checkDb: async () => {
        throw new Error('ECONNREFUSED');
      },
      logRequests: false,
    });
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(503);
    expect(res.body).toMatchObject({ status: 'degraded', db: false });
  });

  it('sets security headers and hides x-powered-by', async () => {
    const app = createApp({ logger, clock, checkDb: async () => true, logRequests: false });
    const res = await request(app).get('/api/health');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });
});

describe('error contract', () => {
  it('unknown /api route → 404 NOT_FOUND body', async () => {
    const app = createApp({ logger, clock, checkDb: async () => true, logRequests: false });
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: 'No such endpoint' } });
  });

  it('malformed JSON → 400 BAD_JSON', async () => {
    const app = createApp({ logger, clock, checkDb: async () => true, logRequests: false });
    const res = await request(app).post('/api/anything').set('Content-Type', 'application/json').send('{bad');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BAD_JSON');
  });

  function appThrowing(err: unknown, log = { error: vi.fn() }) {
    const app = express();
    app.get('/boom', () => {
      throw err;
    });
    app.use(errorHandler(log as any));
    return { app, log };
  }

  it('AppError → its status, code, message and fields', async () => {
    class CardNotAvailableError extends AppError {
      constructor() {
        super(409, 'CARD_NOT_AVAILABLE', 'Card C-07 is already issued');
      }
    }
    const res = await request(appThrowing(new CardNotAvailableError()).app).get('/boom');
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: { code: 'CARD_NOT_AVAILABLE', message: 'Card C-07 is already issued' } });
  });

  it('ZodError → 422 VALIDATION with field paths', async () => {
    const parsed = z
      .object({ showUpRate: z.number().max(1), passRates: z.object({ LVL1: z.number().min(0) }) })
      .safeParse({
        showUpRate: 2,
        passRates: { LVL1: -1 },
      });
    const res = await request(appThrowing(parsed.error).app).get('/boom');
    expect(res.status).toBe(422);
    expect(res.body.error).toMatchObject({ code: 'VALIDATION', fields: ['showUpRate', 'passRates.LVL1'] });
  });

  it('anything else → 500 INTERNAL without leaking details, and is logged', async () => {
    const { app, log } = appThrowing(new Error('relation "Card" does not exist'));
    const res = await request(app).get('/boom');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: { code: 'INTERNAL', message: 'Something went wrong' } });
    expect(log.error).toHaveBeenCalled();
  });
});
