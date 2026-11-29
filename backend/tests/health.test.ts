// =============================================================================
// Backend tests — Health endpoint
// Run: npm run test
// =============================================================================

import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import request from 'supertest';

// Mock environment before importing app
vi.stubEnv('DATABASE_URL', 'postgresql://test:test@localhost:5432/test');
vi.stubEnv('JWT_SECRET', 'test-secret-that-is-at-least-32-characters-long');
vi.stubEnv('NODE_ENV', 'test');

// Mock Prisma to avoid real DB connection in unit tests
vi.mock('../src/config/database.js', () => ({
  prisma: {
    $connect: vi.fn(),
    $disconnect: vi.fn(),
    $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    $transaction: vi.fn(),
  },
}));

let app: typeof import('../src/app.js').app;

beforeAll(async () => {
  const module = await import('../src/app.js');
  app = module.app;
});

describe('GET /api/v1/health', () => {
  it('returns 200 with health status', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.service).toBe('navora-backend');
    expect(res.body.data.status).toBe('healthy');
  });

  it('includes expected fields', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.body.data).toHaveProperty('uptime');
    expect(res.body.data).toHaveProperty('timestamp');
    expect(res.body.data).toHaveProperty('dependencies');
    expect(res.body.data.dependencies).toHaveProperty('database');
  });
});

describe('GET /api/v1/nonexistent', () => {
  it('returns 404 for unknown routes', async () => {
    const res = await request(app).get('/api/v1/nonexistent');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });
});

describe('POST /api/v1/auth/login — validation', () => {
  it('returns 422 on missing fields', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({});
    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('returns 422 on invalid email', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'not-an-email', password: 'Password123' });
    expect(res.status).toBe(422);
  });
});
