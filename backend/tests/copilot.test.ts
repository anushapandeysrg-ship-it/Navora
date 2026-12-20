import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const SECRET = 'test-secret-that-is-at-least-32-characters-long';
vi.stubEnv('DATABASE_URL', 'postgresql://test:test@localhost:5432/test');
vi.stubEnv('JWT_SECRET', SECRET);
vi.stubEnv('NODE_ENV', 'test');

const mocks = vi.hoisted(() => ({
  generate: vi.fn(),
  findCandidates: vi.fn(),
  assignOrder: vi.fn(),
  findOrder: vi.fn(),
}));
vi.mock('../src/services/llm.js', () => ({ generate: mocks.generate }));
vi.mock('../src/services/dispatchService.js', () => ({
  findCandidates: mocks.findCandidates,
  assignOrder: mocks.assignOrder,
  syncDispatch: vi.fn(),
}));
vi.mock('../src/config/database.js', () => ({
  prisma: { order: { findFirstOrThrow: mocks.findOrder }, auditLog: { create: vi.fn() } },
}));

let app: typeof import('../src/app.js').app;
beforeAll(async () => {
  app = (await import('../src/app.js')).app;
});
beforeEach(() => vi.clearAllMocks());

const bearer = (role: string) =>
  `Bearer ${jwt.sign({ sub: `u-${role}`, orgId: 'org1', email: 'a@b.co', role }, SECRET)}`;

describe('copilot', () => {
  it('proposes an assignment without carrying it out', async () => {
    mocks.findOrder.mockResolvedValue({ id: 'o1', orderNumber: 'ORD-1', customerName: 'Acme' });
    mocks.findCandidates.mockResolvedValue([{ driverId: 'd1', name: 'Priya Nair' }]);
    mocks.generate
      .mockResolvedValueOnce({
        role: 'model',
        parts: [{ functionCall: { name: 'propose_assignment', args: { orderNumber: 'ORD-1', driverId: 'd1', reason: 'Nearest' } } }],
      })
      .mockResolvedValueOnce({ role: 'model', parts: [{ text: 'Please confirm.' }] });

    const res = await request(app)
      .post('/api/v1/copilot/chat')
      .set('Authorization', bearer('ADMIN'))
      .send({ messages: [{ role: 'user', text: 'Assign ORD-1' }] });

    expect(res.body.data.text).toBe('Please confirm.');
    expect(res.body.data.proposals[0]).toMatchObject({ orderId: 'o1', driverId: 'd1' });
    expect(mocks.findOrder.mock.calls[0]?.[0].where.organizationId).toBe('org1');
    expect(mocks.assignOrder).not.toHaveBeenCalled();
  });

  it('only lets a manager confirm', async () => {
    const body = { orderId: 'o1', driverId: 'd1' };
    const denied = await request(app).post('/api/v1/copilot/confirm').set('Authorization', bearer('DISPATCHER')).send(body);
    expect(denied.status).toBe(403);
    expect(mocks.assignOrder).not.toHaveBeenCalled();

    const ok = await request(app).post('/api/v1/copilot/confirm').set('Authorization', bearer('OPERATIONS_MANAGER')).send(body);
    expect(ok.status).toBe(201);
    expect(mocks.assignOrder).toHaveBeenCalledWith('org1', 'u-OPERATIONS_MANAGER', 'o1', 'd1', true);
  });
});
