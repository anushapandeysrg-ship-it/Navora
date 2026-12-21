// Delivery batching: planning algorithms, then the API against a disposable database.
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const url = process.env.TEST_DATABASE_URL;
const secret = 'test-secret-that-is-at-least-32-characters-long';
vi.stubEnv('DATABASE_URL', url ?? 'postgresql://unused:unused@localhost:5432/unused');
vi.stubEnv('JWT_SECRET', secret);
vi.stubEnv('LOG_LEVEL', 'error');
vi.stubEnv('OSRM_BASE_URL', 'http://127.0.0.1:9');
const emit = vi.fn();
vi.mock('../src/sockets/index.js', () => ({ emitToOrg: emit }));

const { app } = await import('../src/app.js');
const { prisma } = await import('../src/config/database.js');
const B = await import('../src/services/batching.js');
const { groupOrders } = await import('../src/services/batchService.js');
const { simulateTick } = await import('../src/services/fleetService.js');
type Order = import('../src/services/batching.js').BatchOrder;
type Point = [number, number];

const now = Date.parse('2026-01-01T10:00:00Z');
const order = (id: string, pickup: Point, dropoff: Point, extra: Partial<Order> = {}): Order => ({
  id, orderNumber: id, priority: 'NORMAL', weightKg: 10, deadline: null, pickup, dropoff, ...extra,
});
const near = [
  order('a', [77.606, 12.975], [77.641, 12.971]),
  order('b', [77.61, 12.978], [77.638, 12.974]),
  order('c', [77.603, 12.972], [77.644, 12.969]),
];
const start: Point = [77.6, 12.97];

describe('batching algorithms', () => {
  it('knows when a sequence is valid', () => {
    const [p, d] = B.stopsFor([near[0]!]);
    expect(B.isValidSequence([p!, d!])).toBe(true);
    expect(B.isValidSequence([d!, p!])).toBe(false);
  });

  it('measures a route', () => {
    const plan = B.evaluate(start, B.stopsFor([near[0]!]), [near[0]!], now);
    expect(plan.stops.map((s) => s.type)).toEqual(['PICKUP', 'DELIVERY']);
    expect(plan.km).toBeGreaterThan(4);
    expect(plan.stops[1]!.etaMin).toBeGreaterThan(plan.stops[0]!.etaMin);
    expect(plan.stops[1]!.fraction).toBe(1);
  });

  it('always puts a pickup before its delivery, from nearest-neighbour and from improvement', () => {
    const seq = B.nearestNeighbour(start, near, now);
    expect(seq).toHaveLength(6);
    expect(B.isValidSequence(seq)).toBe(true);
    expect(B.isValidSequence(B.improve(start, seq, near, now))).toBe(true);
  });

  it('never makes a route worse by improving it', () => {
    const seq = B.nearestNeighbour(start, near, now);
    const before = B.cost(B.evaluate(start, seq, near, now));
    expect(B.cost(B.evaluate(start, B.improve(start, seq, near, now), near, now))).toBeLessThanOrEqual(before);
  });

  it('fixes a deliberately poor sequence', () => {
    const bad = [...B.stopsFor([near[0]!, near[1]!, near[2]!])]; // p a, d a, p b, d b, p c, d c
    const better = B.improve(start, bad, near, now);
    expect(B.cost(B.evaluate(start, better, near, now))).toBeLessThan(B.cost(B.evaluate(start, bad, near, now)));
  });

  it('serves a delivery that is about to run out of time first', () => {
    const rush = [
      order('slow', [77.606, 12.975], [77.607, 12.976]),
      order('rush', [77.606, 12.975], [77.66, 12.99], { deadline: new Date(now + 25 * 60_000) }),
    ];
    const seq = B.nearestNeighbour(start, rush, now);
    expect(seq.findIndex((s) => s.orderId === 'rush' && s.type === 'DELIVERY')).toBeLessThan(seq.findIndex((s) => s.orderId === 'slow' && s.type === 'DELIVERY'));
  });

  it('uses less distance than separate trips for orders that share an area', () => {
    const { plan } = B.sequenceStops(start, near, now);
    const separate = B.separateTrips(start, near, now);
    expect(plan.km).toBeLessThan(separate.km * 0.8);
  });

  it('groups points through neighbours, like DBSCAN with one point minimum', () => {
    const g = B.clusterPoints([
      { id: 'x', point: [77.6, 12.97] }, { id: 'y', point: [77.63, 12.97] }, { id: 'z', point: [77.66, 12.97] }, { id: 'far', point: [78.2, 13.5] },
    ], 4);
    expect(g.get('x')).toBe(g.get('y'));
    expect(g.get('y')).toBe(g.get('z')); // 3.2 km steps chain together
    expect(g.get('far')).not.toBe(g.get('x'));
  });

  it('packs orders within capacity and the order limit', () => {
    const o = (id: string, kg: number) => order(id, start, start, { weightKg: kg });
    const { bins, tooHeavy } = B.packOrders([o('1', 60), o('2', 60), o('3', 30), o('4', 500)], 100, 3);
    expect(tooHeavy.map((x) => x.id)).toEqual(['4']);
    expect(bins.every((b) => b.load <= 100)).toBe(true);
    expect(bins.map((b) => b.orders.map((x) => x.id))).toEqual([['1', '3'], ['2']]);
    expect(B.packOrders(near, 1000, 2).bins[0]!.orders).toHaveLength(2);
  });
});

describe.skipIf(!url)('batching API', () => {
  const run = Date.now().toString(36);
  let orgId: string, token: string, viewer: string, dispatcher: string, otherToken: string;
  let counter = 0;

  const api = (method: 'get' | 'post' | 'patch', path: string, auth = token) =>
    request(app)[method](`/api/v1${path}`).set('Authorization', `Bearer ${auth}`);
  const data = async (req: request.Test, status = 200) => {
    const res = await req;
    expect(res.status, JSON.stringify(res.body)).toBe(status);
    return res.body.data;
  };
  const driver = (n: number) =>
    data(api('post', '/drivers').send({ firstName: 'Bt', lastName: `Driver${n}`, email: `b${n}-${run}@example.com`, phone: '9000000000', licenseNumber: `BL${n}-${run}` }), 201);
  const vehicle = async (n: number, driverId: string, extra: object = {}) => {
    const v = await data(api('post', '/vehicles').send({ plateNumber: `B${n}-${run}`, make: 'Tata', model: 'Ace', year: 2024, type: 'VAN', capacityKg: 200, driverId, ...extra }), 201);
    await prisma.vehicle.update({ where: { id: v.id }, data: { currentLatitude: 12.974, currentLongitude: 77.605 } });
    return v;
  };
  const order = (p: Point, d: Point, extra: object = {}) =>
    data(api('post', '/orders').send({
      customerName: `Batch Customer ${++counter}`, priority: 'NORMAL', weightKg: 20,
      pickupAddress: 'Pickup', pickupLatitude: p[1], pickupLongitude: p[0],
      deliveryAddress: 'Drop', deliveryLatitude: d[1], deliveryLongitude: d[0], ...extra,
    }), 201);
  const snapshot = async () => ({
    dispatches: await prisma.dispatch.count({ where: { organizationId: orgId } }),
    routes: await prisma.route.count({ where: { organizationId: orgId } }),
    pending: await prisma.order.count({ where: { organizationId: orgId, status: 'PENDING' } }),
    notices: await prisma.notification.count({ where: { organizationId: orgId } }),
  });
  const clean = async () => {
    // Between tests: finish every order and free the fleet so each test starts clean
    await prisma.deliveryBatch.updateMany({ where: { organizationId: orgId, status: 'PROPOSED' }, data: { status: 'CANCELLED' } });
    await prisma.order.updateMany({ where: { organizationId: orgId, status: { in: ['PENDING', 'ASSIGNED', 'IN_TRANSIT'] } }, data: { status: 'CANCELLED' } });
    await prisma.dispatch.updateMany({ where: { organizationId: orgId, status: 'ACTIVE' }, data: { status: 'CANCELLED' } });
    await prisma.driver.updateMany({ where: { organizationId: orgId }, data: { status: 'AVAILABLE' } });
  };

  beforeAll(async () => {
    const make = async (slug: string) => {
      const org = await prisma.organization.create({ data: { name: slug, slug: `${slug}-${run}` } });
      const user = await prisma.user.create({ data: { organizationId: org.id, email: `${slug}-${run}@example.com`, passwordHash: 'unused', firstName: 'T', lastName: 'A', role: 'ADMIN' } });
      return { org, user };
    };
    const a = await make('bat');
    const b = await make('batother');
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

  const NEAR: [Point, Point][] = [
    [[77.606, 12.975], [77.641, 12.971]], [[77.61, 12.978], [77.638, 12.974]], [[77.603, 12.972], [77.644, 12.969]],
  ];
  const FAR: [Point, Point] = [[77.66, 12.845], [77.67, 12.85]];

  it('groups with PostGIS exactly as the code fallback would', async () => {
    await clean();
    const made = [];
    for (const [p, d] of [...NEAR, FAR]) made.push(await order(p, d));
    const batchOrders = made.map((o: { id: string }, i: number) => order_(o.id, [...NEAR, FAR][i]![0], [...NEAR, FAR][i]![1]));
    const { groups, engine } = await groupOrders(batchOrders, 5, 4);
    expect(engine).toBe('postgis');
    const sizes = [...groups.values()].map((g) => g.length).sort();
    expect(sizes).toEqual([1, 3]);
    const pc = B.clusterPoints(batchOrders.map((o) => ({ id: o.id, point: o.pickup })), 5);
    expect(new Set(pc.values()).size).toBe(2);
  });

  it('proposes a batch without changing anything', async () => {
    await clean();
    const d1 = await driver(1);
    await vehicle(1, d1.id);
    for (const [p, d] of NEAR) await order(p, d);
    await order(...FAR);
    const before = await snapshot();
    emit.mockClear();

    const res = await data(api('post', '/batches/generate').send({}), 201);
    expect(res.engine).toBe('postgis');
    expect(res.created).toBe(1);
    const [batch] = res.batches;
    expect(batch.status).toBe('PROPOSED');
    expect(batch.orders).toHaveLength(3);
    expect(batch.stops).toHaveLength(6);
    expect(batch.stops.map((s: { sequence: number }) => s.sequence)).toEqual([1, 2, 3, 4, 5, 6]);
    const seen = new Set<string>();
    for (const s of batch.stops) {
      if (s.type === 'PICKUP') seen.add(s.orderId);
      else expect(seen.has(s.orderId)).toBe(true);
    }
    expect(batch.distanceKm).toBeLessThan(batch.separateKm);
    expect(batch.savings.pct).toBeGreaterThanOrEqual(10);
    expect(batch.loadKg).toBe(60);
    expect(batch.capacityKg).toBe(200);
    expect(batch.reasons.length).toBeGreaterThan(2);
    expect(res.unbatched.some((u: { reason: string }) => /close enough/.test(u.reason))).toBe(true);

    // Proposals only: no dispatch, route, status change or notification
    expect(await snapshot()).toEqual(before);
    expect(emit).not.toHaveBeenCalled();
  });

  it('replaces older proposals when generated again', async () => {
    const first = (await data(api('get', '/batches?status=PROPOSED')))[0];
    const again = await data(api('post', '/batches/generate').send({}), 201);
    expect(again.batches).toHaveLength(1);
    expect(again.batches[0].id).not.toBe(first.id);
    expect((await data(api('get', `/batches/${first.id}`))).status).toBe('CANCELLED');
  });

  it('respects vehicle capacity', async () => {
    await clean();
    await prisma.vehicle.updateMany({ where: { organizationId: orgId }, data: { capacityKg: 30 } });
    for (const [p, d] of NEAR) await order(p, d);
    const res = await data(api('post', '/batches/generate').send({}), 201);
    for (const b of res.batches) expect(b.loadKg).toBeLessThanOrEqual(b.capacityKg);
    await prisma.vehicle.updateMany({ where: { organizationId: orgId }, data: { capacityKg: 200 } });
  });

  it('lets a manager edit a proposal and plans the route again', async () => {
    await clean();
    for (const [p, d] of NEAR) await order(p, d);
    const { batches } = await data(api('post', '/batches/generate').send({}), 201);
    const batch = batches[0];
    const drop = batch.orders[0].id;
    const edited = await data(api('patch', `/batches/${batch.id}`).send({ removeOrderIds: [drop] }));
    expect(edited.orders).toHaveLength(2);
    expect(edited.stops).toHaveLength(4);
    expect(edited.loadKg).toBe(40);
    await data(api('patch', `/batches/${batch.id}`).send({ removeOrderIds: [edited.orders[0].id] }), 409);
    await data(api('patch', `/batches/${batch.id}`).send({}), 422);
    await data(api('patch', `/batches/${batch.id}`, dispatcher).send({ removeOrderIds: [drop] }), 403);
    const small = await prisma.vehicle.create({ data: { organizationId: orgId, plateNumber: `SM-${run}`, make: 'x', model: 'y', year: 2020, type: 'VAN', capacityKg: 5, status: 'ACTIVE' } });
    const driverId = batch.driverId;
    await data(api('patch', `/batches/${batch.id}`).send({ driverId, vehicleId: small.id }), 409);
  });

  it('approves in one transaction, then the trip runs stop by stop', async () => {
    await clean();
    const orders = [];
    for (const [p, d] of NEAR) orders.push(await order(p, d));
    const { batches } = await data(api('post', '/batches/generate').send({}), 201);
    const batch = batches[0];
    await data(api('post', `/batches/${batch.id}/approve`, dispatcher), 403);

    const approved = await data(api('post', `/batches/${batch.id}/approve`));
    expect(approved.status).toBe('APPROVED');
    const ids = orders.map((o: { id: string }) => o.id);
    const rows = await prisma.order.findMany({ where: { id: { in: ids } } });
    expect(rows.every((o) => o.status === 'ASSIGNED')).toBe(true);
    const dispatches = await prisma.dispatch.findMany({ where: { orderId: { in: ids } }, include: { route: true } });
    expect(dispatches).toHaveLength(3);
    expect(dispatches.every((d) => d.batchId === batch.id && d.status === 'ACTIVE' && d.driverId === batch.driverId)).toBe(true);
    expect(dispatches.filter((d) => d.route)).toHaveLength(1);
    expect((await prisma.driver.findUniqueOrThrow({ where: { id: batch.driverId } })).status).toBe('ON_DELIVERY');
    const log = await prisma.auditLog.findFirstOrThrow({ where: { organizationId: orgId, action: 'DISPATCH_ASSIGN', entityId: ids[0] } });
    expect(log.newData).toMatchObject({ via: 'batch', batchId: batch.id });

    // Approving twice is refused
    await data(api('post', `/batches/${batch.id}/approve`), 409);
    // Orders in a batch are not "waiting" for the risk engine
    const risk = (await data(api('get', `/risk/orders/${ids[0]}`))).current;
    expect(risk.breakdown.find((f: { key: string }) => f.key === 'assignment').detail).not.toMatch(/No driver|Not yet assigned/);

    // Part way along the route: picked up orders are in transit, the driver is still busy
    const lead = dispatches.find((d) => d.route)!;
    const minutes = lead.route!.durationMin ?? 10;
    await prisma.route.update({ where: { id: lead.route!.id }, data: { startedAt: new Date(Date.now() - (minutes * 60_000 * 0.45) / 10) } });
    await simulateTick();
    const mid = await prisma.order.findMany({ where: { id: { in: ids } } });
    expect(mid.some((o) => o.status === 'IN_TRANSIT')).toBe(true);
    expect((await prisma.driver.findUniqueOrThrow({ where: { id: batch.driverId } })).status).toBe('ON_DELIVERY');

    // At the end every order is delivered and the driver is free again
    await prisma.route.update({ where: { id: lead.route!.id }, data: { startedAt: new Date(Date.now() - 86_400_000) } });
    await simulateTick();
    const end = await prisma.order.findMany({ where: { id: { in: ids } } });
    expect(end.every((o) => o.status === 'DELIVERED')).toBe(true);
    expect((await prisma.dispatch.findMany({ where: { orderId: { in: ids } } })).every((d) => d.status === 'COMPLETED')).toBe(true);
    const done = await prisma.driver.findUniqueOrThrow({ where: { id: batch.driverId } });
    expect(done.status).toBe('AVAILABLE');
    expect(done.totalDeliveries).toBeGreaterThanOrEqual(3);
  });

  it('refuses approval when an order or the driver changed since the proposal', async () => {
    await clean();
    const made = [];
    for (const [p, d] of NEAR) made.push(await order(p, d));
    const { batches } = await data(api('post', '/batches/generate').send({}), 201);
    const batch = batches[0];
    await data(api('patch', `/orders/${made[0].id}/status`).send({ status: 'CANCELLED' }));
    await data(api('post', `/batches/${batch.id}/approve`), 409);
    expect(await prisma.dispatch.count({ where: { batchId: batch.id } })).toBe(0);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: made[1].id } })).status).toBe('PENDING');
    expect((await data(api('get', `/batches/${batch.id}`))).status).toBe('PROPOSED');

    // The driver gets busy elsewhere
    const again = (await data(api('post', '/batches/generate').send({}), 201)).batches[0];
    const other = await order([77.5, 12.9], [77.52, 12.92]);
    await data(api('post', '/dispatches').send({ orderId: other.id, driverId: again.driverId }), 201);
    await data(api('post', `/batches/${again.id}/approve`), 409);
  });

  it('lets only one of two simultaneous approvals win', async () => {
    await clean();
    for (const [p, d] of NEAR) await order(p, d);
    const batch = (await data(api('post', '/batches/generate').send({}), 201)).batches[0];
    const results = await Promise.all([0, 1].map(() => api('post', `/batches/${batch.id}/approve`)));
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(await prisma.dispatch.count({ where: { batchId: batch.id } })).toBe(3);
  });

  it('rejects a proposal with a note', async () => {
    await clean();
    for (const [p, d] of NEAR) await order(p, d);
    const batch = (await data(api('post', '/batches/generate').send({}), 201)).batches[0];
    const r = await data(api('post', `/batches/${batch.id}/reject`).send({ note: 'Customers want separate deliveries' }));
    expect(r.status).toBe('REJECTED');
    expect(r.decisionNote).toMatch(/separate/);
    await data(api('post', `/batches/${batch.id}/reject`).send({}), 409);
    await data(api('post', `/batches/${batch.id}/approve`), 409);
    expect(await prisma.dispatch.count({ where: { batchId: batch.id } })).toBe(0);
  });

  it('validates input and protects the endpoints', async () => {
    await data(api('post', '/batches/generate').send({ maxOrders: 1 }), 422);
    await data(api('post', '/batches/generate').send({ pickupKm: 99 }), 422);
    await data(api('post', '/batches/generate', viewer).send({}), 403);
    await request(app).get('/api/v1/batches').expect(401);
    expect(Array.isArray(await data(api('get', '/batches', viewer)))).toBe(true);
    const mine = (await data(api('get', '/batches')))[0];
    await data(api('get', `/batches/${mine.id}`, otherToken), 404);
    await data(api('post', `/batches/${mine.id}/approve`, otherToken), 404);
    expect(await data(api('get', '/batches', otherToken))).toEqual([]);
  });
});

function order_(id: string, pickup: Point, dropoff: Point): Order {
  return { id, orderNumber: id, priority: 'NORMAL', weightKg: 20, deadline: null, pickup, dropoff };
}
