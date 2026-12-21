// Explainable dispatch: weights, hard eligibility first, explanations, audit and fairness.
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
const { rankCandidates, DEFAULT_WEIGHTS, effectiveWeights } = await import('../src/services/matching.js');
const { weightsSchema, parseWeights } = await import('../src/services/dispatchWeights.js');
const { eligibilityChecks } = await import('../src/services/explainService.js');

const job = { pickup: [77.6, 12.97] as [number, number], dropoff: [77.64, 12.97] as [number, number], weightKg: 50, priority: 'NORMAL' as const, deadline: null };
const driver = (id: string, lat: number, onTime: number, recent = 0) => ({
  driverId: id, name: id, vehicleId: `v-${id}`, plateNumber: id, capacityKg: 100, position: [77.6, lat] as [number, number],
  totalDeliveries: 100, onTimeDeliveries: onTime, recentAssignments: recent,
});

describe('configurable scoring', () => {
  it('keeps the original scores with the default weights', () => {
    const [a] = rankCandidates([driver('a', 12.97, 90)], job);
    const [b] = rankCandidates([driver('a', 12.97, 90)], job, Date.now(), DEFAULT_WEIGHTS);
    expect(b).toEqual(a);
    expect(a!.score).toBe(a!.breakdown.distance + a!.breakdown.record + a!.breakdown.capacity + a!.breakdown.deadline + a!.breakdown.fairness);
    expect(a!.breakdown.distance).toBe(45); // at the pickup
    expect(a!.breakdown.record).toBe(23);
  });

  it('shifts 15 points from record to distance for urgent work', () => {
    expect(effectiveWeights(DEFAULT_WEIGHTS, true)).toMatchObject({ distance: 60, record: 10 });
    expect(effectiveWeights(DEFAULT_WEIGHTS, false)).toEqual(DEFAULT_WEIGHTS);
  });

  it('lets weights change who comes first', () => {
    const pair = [driver('near', 12.975, 60), driver('reliable', 12.9, 99)];
    expect(rankCandidates(pair, job)[0]!.driverId).toBe('near');
    const recordHeavy = { distance: 10, record: 70, capacity: 10, deadline: 10, fairness: 0 };
    expect(rankCandidates(pair, job, Date.now(), recordHeavy)[0]!.driverId).toBe('reliable');
  });

  it('favours drivers with fewer recent assignments when fairness is weighted', () => {
    const pair = [driver('busy', 12.97, 90, 10), driver('rested', 12.97, 90, 1)];
    expect(rankCandidates(pair, job)[0]!.driverId).toBe('busy'); // tie, stable order
    const fair = rankCandidates(pair, job, Date.now(), { distance: 35, record: 20, capacity: 10, deadline: 15, fairness: 20 });
    expect(fair[0]!.driverId).toBe('rested');
    expect(fair[0]!.breakdown.fairness).toBe(20);
    expect(fair[1]!.breakdown.fairness).toBe(0);
  });

  it('validates weights', () => {
    expect(weightsSchema.safeParse(DEFAULT_WEIGHTS).success).toBe(true);
    expect(weightsSchema.safeParse({ ...DEFAULT_WEIGHTS, fairness: 5 }).success).toBe(false);
    expect(weightsSchema.safeParse({ ...DEFAULT_WEIGHTS, distance: -5, fairness: 50 }).success).toBe(false);
    expect(parseWeights({ nonsense: true })).toEqual(DEFAULT_WEIGHTS);
    expect(parseWeights(null)).toEqual(DEFAULT_WEIGHTS);
  });

  it('checks hard eligibility rules', () => {
    const van = { status: 'ACTIVE', isActive: true, capacityKg: 100, plateNumber: 'KA1' };
    expect(eligibilityChecks({ isActive: true, status: 'AVAILABLE' }, van, false, 50).every((c) => c.passed)).toBe(true);
    const failed = (d: object, v: object | null, busy: boolean, kg: number) =>
      eligibilityChecks({ isActive: true, status: 'AVAILABLE', ...d }, v as never, busy, kg).filter((c) => !c.passed).map((c) => c.key);
    expect(failed({ status: 'OFF_DUTY' }, van, false, 50)).toEqual(['driver_available']);
    expect(failed({}, { ...van, status: 'IN_MAINTENANCE' }, false, 50)).toEqual(['vehicle_in_service']);
    expect(failed({}, van, true, 50)).toEqual(['vehicle_free']);
    expect(failed({}, van, false, 500)).toEqual(['capacity']);
    expect(failed({}, null, false, 5)).toContain('vehicle_assigned');
  });
});

describe.skipIf(!url)('explainable dispatch API', () => {
  const run = Date.now().toString(36);
  let orgId: string, token: string, viewer: string, otherToken: string, dispatcher: string;

  const api = (method: 'get' | 'post' | 'put', path: string, auth = token) =>
    request(app)[method](`/api/v1${path}`).set('Authorization', `Bearer ${auth}`);
  const data = async (req: request.Test, status = 200) => {
    const res = await req;
    expect(res.status, JSON.stringify(res.body)).toBe(status);
    return res.body.data;
  };
  const driver = (n: number, extra: object = {}) =>
    data(api('post', '/drivers').send({
      firstName: 'Ex', lastName: `Driver${n}`, email: `e${n}-${run}@example.com`, phone: '9000000000', licenseNumber: `EL${n}-${run}`, ...extra,
    }), 201);
  const vehicle = (n: number, extra: object = {}) =>
    data(api('post', '/vehicles').send({
      plateNumber: `E${n}-${run}`, make: 'Tata', model: 'Ace', year: 2024, type: 'VAN', capacityKg: 100, ...extra,
    }), 201);
  const order = (extra: object = {}) =>
    data(api('post', '/orders').send({
      customerName: 'Ex Customer', priority: 'NORMAL', weightKg: 20,
      pickupAddress: 'MG Road', pickupLatitude: 12.975, pickupLongitude: 77.606,
      deliveryAddress: 'Indiranagar', deliveryLatitude: 12.971, deliveryLongitude: 77.641, ...extra,
    }), 201);

  beforeAll(async () => {
    const make = async (slug: string) => {
      const org = await prisma.organization.create({ data: { name: slug, slug: `${slug}-${run}` } });
      const user = await prisma.user.create({
        data: { organizationId: org.id, email: `${slug}-${run}@example.com`, passwordHash: 'unused', firstName: 'T', lastName: 'A', role: 'ADMIN' },
      });
      return { org, user };
    };
    const a = await make('exp');
    const b = await make('expother');
    orgId = a.org.id;
    const sign = (u: { id: string; email: string }, o: string, role: string) => jwt.sign({ sub: u.id, orgId: o, email: u.email, role }, secret);
    token = sign(a.user, orgId, 'ADMIN');
    viewer = sign(a.user, orgId, 'VIEWER');
    dispatcher = sign(a.user, orgId, 'DISPATCHER');
    otherToken = sign(b.user, b.org.id, 'ADMIN');
  });
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('explains a ranking and lists who was left out and why', async () => {
    const [d1, d2, off, nobike, small, shop] = [await driver(1), await driver(2), await driver(3), await driver(4), await driver(5), await driver(6)];
    await vehicle(1, { driverId: d1.id });
    await vehicle(2, { driverId: d2.id, capacityKg: 400 });
    await vehicle(3, { driverId: off.id });
    await vehicle(5, { driverId: small.id, capacityKg: 5 });
    await vehicle(6, { driverId: shop.id, status: 'IN_MAINTENANCE' });
    await data(request(app).patch(`/api/v1/drivers/${off.id}/status`).set('Authorization', `Bearer ${token}`).send({ status: 'OFF_DUTY' }));
    const job = await order({ weightKg: 50 });

    const e = await data(api('get', `/dispatches/explain?orderId=${job.id}`));
    expect(e.candidates.map((c: { driverId: string }) => c.driverId).sort()).toEqual([d1.id, d2.id].sort());
    const [first, second] = e.candidates;
    expect(first.rank).toBe(1);
    expect(first.score).toBeGreaterThanOrEqual(second.score);
    expect(second.behindBest).toBe(first.score - second.score);
    expect(first.eligibility.passed).toBe(true);
    expect(first.eligibility.checks.every((c: { passed: boolean }) => c.passed)).toBe(true);
    expect(first.factors.reduce((s: number, f: { points: number }) => s + f.points, 0)).toBe(first.score);
    expect(first.factors.map((f: { key: string }) => f.key)).toEqual(['distance', 'record', 'capacity', 'deadline', 'fairness']);
    expect(first.summary).toMatch(/scores \d+\/100/);
    expect(e.weights.usingDefaults).toBe(true);
    expect(e.rule).toMatch(/Hard eligibility is checked first/);

    const why = (id: string) => e.excluded.find((x: { driverId: string }) => x.driverId === id);
    expect(why(off.id).failed.join()).toMatch(/off duty/);
    expect(why(nobike.id).failed.join()).toMatch(/No free vehicle|vehicle/i);
    expect(why(small.id).failed.join()).toMatch(/50 kg load, 5 kg/);
    expect(why(shop.id).failed.join()).toMatch(/maintenance/);
  });

  it('applies weights only after eligibility, and changes the scores they should', async () => {
    const job = await order();
    const before = (await data(api('get', `/dispatches/explain?orderId=${job.id}`))).candidates;
    await data(api('put', '/dispatches/weights').send({ distance: 10, record: 10, capacity: 10, deadline: 10, fairness: 60 }));
    const e = await data(api('get', `/dispatches/explain?orderId=${job.id}`));
    expect(e.weights.usingDefaults).toBe(false);
    expect(e.candidates.map((c: { driverId: string }) => c.driverId).sort()).toEqual(before.map((c: { driverId: string }) => c.driverId).sort());
    expect(e.excluded.length).toBeGreaterThan(0); // a heavy weight never re-admits an ineligible driver
    expect(e.candidates[0].factors.find((f: { key: string }) => f.key === 'fairness').weight).toBe(60);
    const log = await prisma.auditLog.findFirstOrThrow({ where: { organizationId: orgId, entityType: 'DispatchWeights' }, orderBy: { createdAt: 'desc' } });
    expect((log.newData as { fairness: number }).fairness).toBe(60);

    await data(api('post', '/dispatches/weights/reset'));
    expect((await data(api('get', '/dispatches/weights'))).distance).toBe(45);
  });

  it('validates and protects the weights', async () => {
    const ok = { distance: 45, record: 25, capacity: 10, deadline: 20, fairness: 0 };
    await data(api('put', '/dispatches/weights').send({ ...ok, fairness: 10 }), 422);
    await data(api('put', '/dispatches/weights').send({ ...ok, distance: 101, record: -31 }), 422);
    await data(api('put', '/dispatches/weights').send({ distance: 100 }), 422);
    await data(api('put', '/dispatches/weights', dispatcher).send(ok), 403);
    await data(api('post', '/dispatches/weights/reset', dispatcher), 403);
    await data(api('get', '/dispatches/weights', viewer), 403);
    expect((await data(api('get', '/dispatches/weights', dispatcher))).deadline).toBe(20);
  });

  it('records what was recommended and whether the manager followed it', async () => {
    const [x, y] = [await driver(7), await driver(8)];
    await vehicle(7, { driverId: x.id });
    await vehicle(8, { driverId: y.id });
    const followed = await order();
    const top = (await data(api('get', `/dispatches/explain?orderId=${followed.id}`))).candidates[0];
    await data(api('post', '/dispatches').send({ orderId: followed.id, driverId: top.driverId }), 201);
    const log1 = await prisma.auditLog.findFirstOrThrow({ where: { organizationId: orgId, action: 'DISPATCH_ASSIGN', entityId: followed.id } });
    expect((log1.newData as { decision: { followedTop: boolean; chosenRank: number } }).decision).toMatchObject({ followedTop: true, chosenRank: 1 });

    const second = await order();
    const ranking = (await data(api('get', `/dispatches/explain?orderId=${second.id}`))).candidates;
    if (ranking.length > 1) {
      const pick = ranking[ranking.length - 1];
      await data(api('post', '/dispatches').send({ orderId: second.id, driverId: pick.driverId, overrideReason: 'Customer asked for this driver' }), 201);
      const log2 = await prisma.auditLog.findFirstOrThrow({ where: { organizationId: orgId, action: 'DISPATCH_ASSIGN', entityId: second.id } });
      expect((log2.newData as { decision: object }).decision).toMatchObject({
        followedTop: false, chosenRank: ranking.length, recommendedDriverId: ranking[0].driverId, overrideReason: 'Customer asked for this driver',
      });
    }
    await data(api('post', '/dispatches').send({ orderId: (await order()).id, driverId: top.driverId, overrideReason: 'x'.repeat(301) }), 422);
  });

  it('reports fairness and overrides', async () => {
    const f = await data(api('get', '/dispatches/fairness?days=7'));
    expect(f.totalAssignments).toBeGreaterThan(0);
    expect(f.perDriver.reduce((s: number, d: { assignments: number }) => s + d.assignments, 0)).toBe(f.totalAssignments);
    expect(f.decisions.total).toBeGreaterThan(0);
    expect(f.decisions.followedTop + f.decisions.overridden).toBe(f.decisions.total);
    await data(api('get', '/dispatches/fairness?days=0'), 422);
    await data(api('get', '/dispatches/fairness', viewer), 403);
  });

  it('refuses orders that cannot be dispatched and other organizations', async () => {
    const job = await order();
    await data(api('get', '/dispatches/explain'), 422);
    await data(api('get', `/dispatches/explain?orderId=${job.id}`, otherToken), 404);
    await data(api('get', `/dispatches/explain?orderId=${job.id}`, viewer), 403);
    await request(app).get(`/api/v1/dispatches/explain?orderId=${job.id}`).expect(401);
    await data(request(app).patch(`/api/v1/orders/${job.id}/status`).set('Authorization', `Bearer ${token}`).send({ status: 'CANCELLED' }));
    await data(api('get', `/dispatches/explain?orderId=${job.id}`), 409);
  });
});
