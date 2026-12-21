// What-if simulator against a disposable database (see integration.test.ts).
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
const { findBlockers, poolAfter } = await import('../src/services/simulationService.js');

describe('simulation helpers', () => {
  const van = { status: 'ACTIVE', capacityKg: 100, plateNumber: 'KA01', onDelivery: false };
  it('finds no blockers for an idle driver and a fitting vehicle', () => {
    expect(findBlockers({ status: 'AVAILABLE' }, van, 50)).toEqual([]);
  });
  it('lists every blocker', () => {
    const out = findBlockers({ status: 'OFF_DUTY' }, { ...van, status: 'IN_MAINTENANCE', onDelivery: true }, 500);
    expect(out).toHaveLength(4);
  });
  it('reports a missing vehicle', () => {
    expect(findBlockers({ status: 'AVAILABLE' }, null, 5)[0]).toMatch(/No free vehicle/);
  });
  it('removes the chosen driver and vehicle from the pool', () => {
    const pool = {
      drivers: [{ id: 'a', vehicle: { id: 'v1' } }, { id: 'b', vehicle: { id: 'v2' } }],
      vehicles: [{ id: 'v1', driverId: 'a' }, { id: 'v2', driverId: 'b' }],
    } as never;
    const after = poolAfter(pool, 'a', 'v2') as unknown as { drivers: { id: string; vehicle: unknown }[]; vehicles: { id: string }[] };
    expect(after.drivers.map((d) => d.id)).toEqual(['b']);
    expect(after.drivers[0]!.vehicle).toBeNull();
    expect(after.vehicles.map((v) => v.id)).toEqual(['v1']);
  });
});

describe.skipIf(!url)('what-if simulator API', () => {
  const run = Date.now().toString(36);
  let orgId: string, otherOrg: string, token: string, viewer: string, otherToken: string;

  const api = (method: 'get' | 'post' | 'patch', path: string, auth = token) =>
    request(app)[method](`/api/v1${path}`).set('Authorization', `Bearer ${auth}`);
  const data = async (req: request.Test, status = 200) => {
    const res = await req;
    expect(res.status, JSON.stringify(res.body)).toBe(status);
    return res.body.data;
  };
  const driver = (n: number) =>
    data(api('post', '/drivers').send({
      firstName: 'Sim', lastName: `Driver${n}`, email: `s${n}-${run}@example.com`, phone: '9000000000', licenseNumber: `SL${n}-${run}`,
    }), 201);
  const vehicle = (n: number, extra: object = {}) =>
    data(api('post', '/vehicles').send({
      plateNumber: `S${n}-${run}`, make: 'Tata', model: 'Ace', year: 2024, type: 'VAN', capacityKg: 100, ...extra,
    }), 201);
  const order = (extra: object = {}) =>
    data(api('post', '/orders').send({
      customerName: 'Sim Customer', priority: 'NORMAL', weightKg: 20,
      pickupAddress: 'MG Road', pickupLatitude: 12.975, pickupLongitude: 77.606,
      deliveryAddress: 'Indiranagar', deliveryLatitude: 12.971, deliveryLongitude: 77.641, ...extra,
    }), 201);
  const counts = async () => ({
    orders: await prisma.order.findMany({ where: { organizationId: orgId }, orderBy: { id: 'asc' }, select: { id: true, status: true, updatedAt: true } }),
    drivers: await prisma.driver.findMany({ where: { organizationId: orgId }, orderBy: { id: 'asc' }, select: { id: true, status: true, updatedAt: true } }),
    vehicles: await prisma.vehicle.findMany({ where: { organizationId: orgId }, orderBy: { id: 'asc' }, select: { id: true, status: true, driverId: true, updatedAt: true } }),
    dispatches: await prisma.dispatch.count({ where: { organizationId: orgId } }),
    routes: await prisma.route.count({ where: { organizationId: orgId } }),
    notifications: await prisma.notification.count({ where: { organizationId: orgId } }),
    audit: await prisma.auditLog.count({ where: { organizationId: orgId } }),
  });

  beforeAll(async () => {
    const make = async (slug: string) => {
      const org = await prisma.organization.create({ data: { name: slug, slug: `${slug}-${run}` } });
      const user = await prisma.user.create({
        data: { organizationId: org.id, email: `${slug}-${run}@example.com`, passwordHash: 'unused', firstName: 'T', lastName: 'A', role: 'ADMIN' },
      });
      return { org, user };
    };
    const a = await make('sim');
    const b = await make('simother');
    orgId = a.org.id;
    otherOrg = b.org.id;
    const sign = (u: { id: string; email: string }, o: string, role: string) => jwt.sign({ sub: u.id, orgId: o, email: u.email, role }, secret);
    token = sign(a.user, orgId, 'ADMIN');
    viewer = sign(a.user, orgId, 'VIEWER');
    otherToken = sign(b.user, otherOrg, 'ADMIN');
  });
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('compares several candidates and never changes anything', async () => {
    const [d1, d2, d3] = [await driver(1), await driver(2), await driver(3)];
    await vehicle(1, { driverId: d1.id });
    await vehicle(2, { driverId: d2.id, capacityKg: 500 });
    await vehicle(3, { driverId: d3.id });
    const job = await order({ scheduledAt: new Date(Date.now() + 3 * 3_600_000).toISOString() });
    emit.mockClear();
    const before = await counts();

    const sim = await data(api('post', '/dispatches/simulate').send({
      orderId: job.id, candidates: [{ driverId: d1.id }, { driverId: d2.id }, { driverId: d3.id }],
    }));
    expect(sim.readOnly).toBe(true);
    expect(sim.candidates).toHaveLength(3);
    expect(sim.candidates.every((c: { eligible: boolean }) => c.eligible)).toBe(true);
    expect(sim.bestIndex).not.toBeNull();
    const best = sim.candidates[sim.bestIndex];
    expect(best.score).toBe(Math.max(...sim.candidates.map((c: { score: number }) => c.score)));
    expect(best.impact.scenario.after.idleDrivers).toBe(best.impact.scenario.before.idleDrivers - 1);
    expect(sim.candidates[0].meetsDeadline).toBe(true);
    expect(sim.candidates[0].estimatedRoute).toBe(true); // routing is stubbed unreachable

    expect(await counts()).toEqual(before); // read-only guarantee
    expect(emit).not.toHaveBeenCalled();
  });

  it('defaults to the top recommendations', async () => {
    const job = await order();
    const sim = await data(api('post', '/dispatches/simulate').send({ orderId: job.id }));
    expect(sim.candidates.length).toBeGreaterThan(0);
    expect(sim.candidates.length).toBeLessThanOrEqual(3);
  });

  it('explains ineligible drivers, small vehicles, maintenance and busy vehicles', async () => {
    const off = await driver(4);
    await data(api('patch', `/drivers/${off.id}/status`).send({ status: 'OFF_DUTY' }));
    const ok = await driver(5);
    const small = await vehicle(4, { capacityKg: 5 });
    const shop = await vehicle(5, { status: 'IN_MAINTENANCE' });
    const busy = await driver(6);
    const busyVan = await vehicle(6, { driverId: busy.id });
    await data(api('post', '/dispatches').send({ orderId: (await order()).id, driverId: busy.id }), 201);
    const job = await order({ weightKg: 50 });

    const sim = await data(api('post', '/dispatches/simulate').send({
      orderId: job.id,
      candidates: [{ driverId: off.id }, { driverId: ok.id, vehicleId: small.id }, { driverId: ok.id, vehicleId: shop.id }, { driverId: ok.id, vehicleId: busyVan.id }],
    }));
    const [onLeave, tooSmall, repair, taken] = sim.candidates;
    expect(onLeave.eligible).toBe(false);
    expect(tooSmall.blockers.join()).toMatch(/carries 5 kg/);
    expect(tooSmall.capacity.fits).toBe(false);
    expect(repair.blockers.join()).toMatch(/maintenance/);
    expect(taken.blockers.join()).toMatch(/another delivery/);
    expect(sim.candidates.every((c: { score: number | null }) => c.score === null)).toBe(true);
    expect(sim.bestIndex).toBeNull();
  });

  it('flags an expired deadline and a deadline that cannot be met', async () => {
    const d = await driver(7);
    await vehicle(7, { driverId: d.id });
    const late = await order({ scheduledAt: new Date(Date.now() - 600_000).toISOString() });
    const sim = await data(api('post', '/dispatches/simulate').send({ orderId: late.id, candidates: [{ driverId: d.id }] }));
    expect(sim.candidates[0].meetsDeadline).toBe(false);
    expect(sim.candidates[0].deadlineSlackMin).toBeLessThan(0);
    expect(sim.bestIndex).toBeNull();
    expect(sim.warnings.join()).toMatch(/deadline has already passed/);
  });

  it('refuses orders that are not pending', async () => {
    const job = await order();
    await data(api('patch', `/orders/${job.id}/status`).send({ status: 'CANCELLED' }));
    await data(api('post', '/dispatches/simulate').send({ orderId: job.id }), 409);
  });

  it('checks access and organization isolation', async () => {
    const d = await driver(8);
    const job = await order();
    await request(app).post('/api/v1/dispatches/simulate').send({ orderId: job.id }).expect(401);
    await data(api('post', '/dispatches/simulate', viewer).send({ orderId: job.id }), 403);
    await data(api('post', '/dispatches/simulate', otherToken).send({ orderId: job.id }), 404);
    await data(api('post', '/dispatches/simulate', otherToken).send({ orderId: 'nope' }), 404);
    await data(api('post', '/dispatches/simulate').send({ orderId: job.id, candidates: [{ driverId: 'missing' }] }), 404);
    await data(api('post', '/dispatches/simulate').send({ candidates: [{ driverId: d.id }] }), 422);
  });

  it('revalidates on approval when things changed after the simulation', async () => {
    const [x, y] = [await driver(9), await driver(10)];
    await vehicle(9, { driverId: x.id });
    await vehicle(10, { driverId: y.id });
    const job = await order();
    const rival = await order();
    const sim = await data(api('post', '/dispatches/simulate').send({ orderId: job.id, candidates: [{ driverId: x.id }] }));
    expect(sim.candidates[0].eligible).toBe(true);

    // Someone else takes the driver first
    await data(api('post', '/dispatches').send({ orderId: rival.id, driverId: x.id }), 201);
    await data(api('post', '/dispatches').send({ orderId: job.id, driverId: x.id, via: 'simulation' }), 409);
    expect(await prisma.dispatch.count({ where: { orderId: job.id } })).toBe(0);

    // The order is cancelled between simulation and approval
    await data(api('patch', `/orders/${job.id}/status`).send({ status: 'CANCELLED' }));
    const stale = await api('post', '/dispatches').send({ orderId: job.id, driverId: y.id, via: 'simulation' });
    expect(stale.status).toBe(409);
  });

  it('approves through the dispatch service and logs the simulation', async () => {
    const d = await driver(11);
    await vehicle(11, { driverId: d.id });
    const job = await order();
    await data(api('post', '/dispatches/simulate').send({ orderId: job.id, candidates: [{ driverId: d.id }] }));
    const made = await data(api('post', '/dispatches').send({ orderId: job.id, driverId: d.id, via: 'simulation' }), 201);
    expect(made.driverId).toBe(d.id);
    const log = await prisma.auditLog.findFirstOrThrow({ where: { organizationId: orgId, action: 'DISPATCH_ASSIGN', entityId: job.id } });
    expect((log.newData as { via?: string }).via).toBe('simulation');
  });
});
