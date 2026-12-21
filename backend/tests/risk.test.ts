// Delivery risk engine: pure scoring tests, plus API tests against a disposable database.
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const url = process.env.TEST_DATABASE_URL;
const secret = 'test-secret-that-is-at-least-32-characters-long';
vi.stubEnv('DATABASE_URL', url ?? 'postgresql://unused:unused@localhost:5432/unused');
vi.stubEnv('JWT_SECRET', secret);
vi.stubEnv('LOG_LEVEL', 'error');
vi.stubEnv('OSRM_BASE_URL', 'http://127.0.0.1:9');
vi.mock('../src/sockets/index.js', () => ({ emitToOrg: vi.fn() }));

const { app } = await import('../src/app.js');
const { prisma } = await import('../src/config/database.js');
const { assessRisk, levelOf, atLeast, OVERDUE_FLOOR } = await import('../src/services/riskEngine.js');
const { isDue } = await import('../src/services/riskService.js');
type Input = Parameters<typeof assessRisk>[0];

const now = Date.parse('2026-01-01T10:00:00Z');
const minutesFromNow = (m: number) => new Date(now + m * 60_000);
const calm: Input = {
  now, status: 'IN_TRANSIT', priority: 'NORMAL', fragile: false, weightKg: 20, deadline: minutesFromNow(240),
  assigned: true, pickedUp: true, remainingMin: 15, tripMin: 30, remainingKm: 4, eligibleDrivers: 0,
  driverOnTimeRate: 0.97, vehicle: { inMaintenance: false, capacityKg: 500, maintenanceDueAt: null },
  pendingOrders: 0, idleDrivers: 3, routeEstimated: false,
};

describe('risk scoring', () => {
  it('maps scores to levels at the boundaries', () => {
    expect([0, 29, 30, 59, 60, 79, 80, 100].map(levelOf)).toEqual(
      ['LOW', 'LOW', 'MEDIUM', 'MEDIUM', 'HIGH', 'HIGH', 'CRITICAL', 'CRITICAL']);
    expect(atLeast('CRITICAL', 'HIGH')).toBe(true);
    expect(atLeast('MEDIUM', 'HIGH')).toBe(false);
  });

  it('keeps factor weights at 100 and the breakdown equal to the score', () => {
    const r = assessRisk({ ...calm, deadline: minutesFromNow(20), priority: 'URGENT', fragile: true });
    expect(r.breakdown.filter((f) => f.key !== 'overdue').reduce((s, f) => s + f.max, 0)).toBe(100);
    expect(Math.round(r.breakdown.reduce((s, f) => s + f.points, 0))).toBe(r.score);
  });

  it('scores a comfortable delivery low and explains it', () => {
    const r = assessRisk(calm);
    expect(r.level).toBe('LOW');
    expect(r.reasons).toEqual(['No significant risk factors']);
    expect(r.actions).toEqual(['No action needed']);
  });

  it('is deterministic', () => {
    expect(assessRisk(calm)).toEqual(assessRisk({ ...calm }));
  });

  it('raises risk as the deadline slack shrinks', () => {
    const at = (m: number) => assessRisk({ ...calm, deadline: minutesFromNow(m) }).score;
    expect(at(240)).toBeLessThan(at(60));
    expect(at(60)).toBeLessThan(at(20));
    expect(at(20)).toBeLessThan(at(5));
  });

  it('puts a passed deadline at critical and says why', () => {
    const r = assessRisk({ ...calm, deadline: minutesFromNow(-30) });
    expect(r.score).toBeGreaterThanOrEqual(OVERDUE_FLOOR);
    expect(r.level).toBe('CRITICAL');
    expect(r.breakdown.some((f) => f.key === 'overdue')).toBe(true);
    expect(r.actions.join()).toMatch(/customer/i);
  });

  it('ignores the deadline factor when none is set', () => {
    const r = assessRisk({ ...calm, deadline: null });
    expect(r.breakdown.find((f) => f.key === 'deadline')!.points).toBe(0);
    expect(r.slackMin).toBeNull();
  });

  it('flags a waiting order that no driver can take', () => {
    const r = assessRisk({
      ...calm, status: 'PENDING', assigned: false, pickedUp: false, remainingMin: null, eligibleDrivers: 0,
      deadline: minutesFromNow(60), driverOnTimeRate: null, vehicle: null, pendingOrders: 8, idleDrivers: 0,
    });
    expect(r.breakdown.find((f) => f.key === 'assignment')!.points).toBe(15);
    expect(r.actions.join()).toMatch(/Free up a driver/);
    expect(r.level).not.toBe('LOW');
  });

  it('counts vehicle problems and unreliable drivers', () => {
    const ok = assessRisk(calm).score;
    const shop = assessRisk({ ...calm, vehicle: { inMaintenance: true, capacityKg: 500, maintenanceDueAt: null } });
    expect(shop.score - ok).toBe(10);
    expect(assessRisk({ ...calm, driverOnTimeRate: 0.6 }).score).toBeGreaterThan(ok);
  });

  it('decides when a check is due', () => {
    expect(isDue(null, 5, now)).toBe(true);
    expect(isDue(new Date(now - 4 * 60_000), 5, now)).toBe(false);
    expect(isDue(new Date(now - 5 * 60_000), 5, now)).toBe(true);
  });
});

describe.skipIf(!url)('risk API', () => {
  const run = Date.now().toString(36);
  let orgId: string, token: string, viewer: string, otherToken: string;

  const api = (method: 'get' | 'post' | 'patch', path: string, auth = token) =>
    request(app)[method](`/api/v1${path}`).set('Authorization', `Bearer ${auth}`);
  const data = async (req: request.Test, status = 200) => {
    const res = await req;
    expect(res.status, JSON.stringify(res.body)).toBe(status);
    return res.body.data;
  };
  const order = (extra: object = {}) =>
    data(api('post', '/orders').send({
      customerName: `Risk Customer ${Math.random().toString(36).slice(2, 6)}`, priority: 'NORMAL', weightKg: 20,
      pickupAddress: 'MG Road', pickupLatitude: 12.975, pickupLongitude: 77.606,
      deliveryAddress: 'Indiranagar', deliveryLatitude: 12.971, deliveryLongitude: 77.641, ...extra,
    }), 201);
  const assessments = () => prisma.deliveryRiskAssessment.count({ where: { organizationId: orgId } });
  const notices = () => prisma.notification.count({ where: { organizationId: orgId, category: 'RISK' } });

  beforeAll(async () => {
    const make = async (slug: string) => {
      const org = await prisma.organization.create({ data: { name: slug, slug: `${slug}-${run}` } });
      const user = await prisma.user.create({
        data: { organizationId: org.id, email: `${slug}-${run}@example.com`, passwordHash: 'unused', firstName: 'T', lastName: 'A', role: 'ADMIN' },
      });
      return { org, user };
    };
    const a = await make('risk');
    const b = await make('riskother');
    orgId = a.org.id;
    const sign = (u: { id: string; email: string }, o: string, role: string) => jwt.sign({ sub: u.id, orgId: o, email: u.email, role }, secret);
    token = sign(a.user, orgId, 'ADMIN');
    viewer = sign(a.user, orgId, 'VIEWER');
    otherToken = sign(b.user, b.org.id, 'ADMIN');
  });
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('ranks open orders and explains each score', async () => {
    const late = await order({ scheduledAt: new Date(Date.now() - 600_000).toISOString() });
    const easy = await order({ scheduledAt: new Date(Date.now() + 8 * 3_600_000).toISOString() });
    const list = await data(api('get', '/risk/orders'));
    expect(list[0].orderId).toBe(late.id);
    expect(list[0].level).toBe('CRITICAL');
    expect(list[0].breakdown.length).toBeGreaterThan(5);
    expect(list[0].actions.length).toBeGreaterThan(0);
    expect(list.find((r: { orderId: string }) => r.orderId === easy.id).score).toBeLessThan(list[0].score);

    expect((await data(api('get', '/risk/orders?level=CRITICAL'))).every((r: { level: string }) => r.level === 'CRITICAL')).toBe(true);
    expect(await data(api('get', `/risk/orders?search=${late.orderNumber}`))).toHaveLength(1);
    await data(api('get', '/risk/orders?level=BOGUS'), 422);
  });

  it('does not write anything when reading', async () => {
    const before = [await assessments(), await notices()];
    await data(api('get', '/risk/orders'));
    await data(api('get', '/risk/summary'));
    expect([await assessments(), await notices()]).toEqual(before);
  });

  it('stores history only on change and never repeats a notification', async () => {
    const first = await data(api('post', '/risk/refresh'));
    expect(first.stored).toBeGreaterThan(0);
    expect(first.notified).toBeGreaterThan(0); // the overdue order is critical
    const rows = await assessments();
    const sent = await notices();

    const second = await data(api('post', '/risk/refresh'));
    expect(second.stored).toBe(0);
    expect(second.notified).toBe(0);
    expect(await assessments()).toBe(rows);
    expect(await notices()).toBe(sent);

    const critical = await prisma.notification.findFirstOrThrow({ where: { organizationId: orgId, category: 'RISK' } });
    expect(critical.relatedEntity).toMatch(/^risk:.+:CRITICAL$/);
  });

  it('respects the notification threshold', async () => {
    await data(api('patch', '/risk/settings').send({ notifyLevel: 'CRITICAL' }));
    const quiet = await order({ scheduledAt: new Date(Date.now() + 10 * 60_000).toISOString(), priority: 'URGENT' });
    const before = await notices();
    await data(api('post', '/risk/refresh'));
    const risk = (await data(api('get', `/risk/orders/${quiet.id}`))).current;
    if (risk.level !== 'CRITICAL') expect(await notices()).toBe(before);
  });

  it('returns detail with history, and marks closed orders', async () => {
    const o = await order({ scheduledAt: new Date(Date.now() - 60_000).toISOString() });
    await data(api('post', '/risk/refresh'));
    const detail = await data(api('get', `/risk/orders/${o.id}`));
    expect(detail.closed).toBe(false);
    expect(detail.history.length).toBeGreaterThan(0);
    await data(api('patch', `/orders/${o.id}/status`).send({ status: 'CANCELLED' }));
    expect((await data(api('get', `/risk/orders/${o.id}`))).closed).toBe(true);
  });

  it('summarizes counts and a daily trend', async () => {
    const s = await data(api('get', '/risk/summary?days=3'));
    expect(s.total).toBe(Object.values(s.counts as Record<string, number>).reduce((a, b) => a + b, 0));
    expect(s.trend).toHaveLength(3);
    expect(s.top.length).toBeLessThanOrEqual(5);
  });

  it('validates and protects settings', async () => {
    expect((await data(api('get', '/risk/settings', viewer))).intervalMin).toBe(5);
    await data(api('patch', '/risk/settings', viewer).send({ intervalMin: 10 }), 403);
    await data(api('patch', '/risk/settings').send({ intervalMin: 0 }), 422);
    await data(api('patch', '/risk/settings').send({ intervalMin: 90 }), 422);
    await data(api('patch', '/risk/settings').send({}), 422);
    expect((await data(api('patch', '/risk/settings').send({ intervalMin: 10, notifyLevel: 'MEDIUM' }))).intervalMin).toBe(10);
    await data(api('post', '/risk/refresh', viewer), 403);
  });

  it('requires authentication and isolates organizations', async () => {
    const o = await order();
    await request(app).get('/api/v1/risk/orders').expect(401);
    await data(api('get', `/risk/orders/${o.id}`, otherToken), 404);
    const theirs = await data(api('get', '/risk/orders', otherToken));
    expect(theirs).toEqual([]);
  });
});
