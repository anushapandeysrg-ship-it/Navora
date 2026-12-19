import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const SECRET = 'test-secret-that-is-at-least-32-characters-long';
vi.stubEnv('DATABASE_URL', 'postgresql://test:test@localhost:5432/test');
vi.stubEnv('JWT_SECRET', SECRET);
vi.stubEnv('NODE_ENV', 'test');

const { notification } = vi.hoisted(() => ({
  notification: { findMany: vi.fn(), count: vi.fn(), updateMany: vi.fn() },
}));
vi.mock('../src/config/database.js', () => ({ prisma: { notification } }));

let app: typeof import('../src/app.js').app;
beforeAll(async () => {
  app = (await import('../src/app.js')).app;
});
beforeEach(() => vi.clearAllMocks());

const bearer = (role: string) =>
  `Bearer ${jwt.sign({ sub: 'u1', orgId: 'org1', email: 'a@b.co', role }, SECRET)}`;

describe('notifications API', () => {
  it('rejects unauthenticated requests', async () => {
    const res = await request(app).get('/api/v1/notifications');
    expect(res.status).toBe(401);
  });

  it('lists only the caller organization', async () => {
    notification.findMany.mockResolvedValue([]);
    notification.count.mockResolvedValue(0);
    const res = await request(app).get('/api/v1/notifications').set('Authorization', bearer('VIEWER'));
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ items: [], unreadCount: 0 });
    expect(notification.findMany.mock.calls[0]?.[0].where).toEqual({ organizationId: 'org1' });
  });

  it('forbids viewers from changing read state', async () => {
    const res = await request(app)
      .patch('/api/v1/notifications/n1')
      .set('Authorization', bearer('VIEWER'))
      .send({ isRead: true });
    expect(res.status).toBe(403);
    expect(notification.updateMany).not.toHaveBeenCalled();
  });

  it('returns 404 for a notification outside the organization', async () => {
    notification.updateMany.mockResolvedValue({ count: 0 });
    const res = await request(app)
      .patch('/api/v1/notifications/other')
      .set('Authorization', bearer('DISPATCHER'))
      .send({ isRead: true });
    expect(res.status).toBe(404);
  });
});
