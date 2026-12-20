// Runs the real API against a disposable PostgreSQL database:
//   TEST_DATABASE_URL=postgresql://user:pass@localhost:5433/navora_test npm test
// Skipped when TEST_DATABASE_URL is not set. Never point it at data you want to keep.
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const url = process.env.TEST_DATABASE_URL;
const secret = 'test-secret-that-is-at-least-32-characters-long';
vi.stubEnv('DATABASE_URL', url ?? 'postgresql://unused:unused@localhost:5432/unused');
vi.stubEnv('JWT_SECRET', secret);
vi.stubEnv('LOG_LEVEL', 'error');
// Nothing listens here, so every route request fails and the fallback is used
vi.stubEnv('OSRM_BASE_URL', 'http://127.0.0.1:9');

const emit = vi.fn();
vi.mock('../src/sockets/index.js', () => ({ emitToOrg: emit }));

const { app } = await import('../src/app.js');
const { prisma } = await import('../src/config/database.js');
const { simulateTick, detectMaintenanceDue } = await import('../src/services/fleetService.js');

describe.skipIf(!url)('operations API with a database', () => {
  const run = Date.now().toString(36);
  let orgId: string;
  let token: string;
  let viewer: string;

  const api = (method: 'get' | 'post' | 'patch' | 'delete', path: string, auth = token) =>
    request(app)[method](`/api/v1${path}`).set('Authorization', `Bearer ${auth}`);
  const data = async (req: request.Test, status = 200) => {
    const res = await req;
    expect(res.status, JSON.stringify(res.body)).toBe(status);
    return res.body.data;
  };
  const notices = async (category: string) =>
    (await data(api('get', `/notifications?category=${category}`))).items as { id: string; relatedEntity: string }[];

  const driver = (n: number) =>
    data(api('post', '/drivers').send({
      firstName: 'Test', lastName: `Driver${n}`, email: `d${n}-${run}@example.com`,
      phone: '9000000000', licenseNumber: `LIC${n}-${run}`,
    }), 201);
  const vehicle = (n: number, extra: object = {}) =>
    data(api('post', '/vehicles').send({
      plateNumber: `T${n}-${run}`, make: 'Tata', model: 'Ace', year: 2024, type: 'VAN', capacityKg: 100, ...extra,
    }), 201);
  const order = (extra: object = {}) =>
    data(api('post', '/orders').send({
      customerName: 'Test Customer', priority: 'NORMAL', weightKg: 20,
      pickupAddress: 'MG Road', pickupLatitude: 12.975, pickupLongitude: 77.606,
      deliveryAddress: 'Indiranagar', deliveryLatitude: 12.971, deliveryLongitude: 77.641, ...extra,
    }), 201);

  beforeAll(async () => {
    const org = await prisma.organization.create({ data: { name: 'Test', slug: `test-${run}` } });
    orgId = org.id;
    const user = await prisma.user.create({
      data: {
        organizationId: orgId, email: `admin-${run}@example.com`, passwordHash: 'unused',
        firstName: 'Test', lastName: 'Admin', role: 'ADMIN',
      },
    });
    const sign = (role: string) => jwt.sign({ sub: user.id, orgId, email: user.email, role }, secret);
    token = sign('ADMIN');
    viewer = sign('VIEWER');
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('creates and updates orders, and keeps their history', async () => {
    const made = await order();
    expect(made.status).toBe('PENDING');
    const edited = await data(api('patch', `/orders/${made.id}`).send({ customerName: 'Changed' }));
    expect(edited.customerName).toBe('Changed');
    await data(api('patch', `/orders/${made.id}/status`).send({ status: 'DELIVERED' }), 409);
    await data(api('patch', `/orders/${made.id}/status`).send({ status: 'CANCELLED' }));
    const full = await data(api('get', `/orders/${made.id}`));
    expect(full.statusHistory.map((h: { status: string }) => h.status)).toEqual(['PENDING', 'CANCELLED']);
    expect((await notices('NEW_ORDER')).some((n) => n.relatedEntity === `order:${made.id}`)).toBe(true);
  });

  it('rejects writes from a viewer', async () => {
    await data(api('post', '/orders', viewer).send({}), 403);
    await data(api('post', '/calendar', viewer).send({}), 403);
  });

  it('only offers available drivers and vehicles that can carry the load', async () => {
    const off = await driver(1);
    await data(api('patch', `/drivers/${off.id}/status`).send({ status: 'UNAVAILABLE' }));
    expect((await notices('DRIVER_UNAVAILABLE')).map((n) => n.relatedEntity)).toContain(`driver:${off.id}`);
    const free = await driver(2);
    const small = await vehicle(1, { capacityKg: 5 });
    const shop = await vehicle(2, { status: 'IN_MAINTENANCE' });
    const job = await order();

    const options = await data(api('get', `/dispatches/options?orderId=${job.id}`));
    expect(options.drivers.map((d: { id: string }) => d.id)).toEqual([free.id]);
    expect(options.vehicles.map((v: { id: string }) => v.id)).not.toContain(small.id);
    expect(options.vehicles.map((v: { id: string }) => v.id)).not.toContain(shop.id);

    const refused = await api('post', '/dispatches').send({ orderId: job.id, driverId: free.id, vehicleId: small.id });
    expect(refused.status).toBe(409);
    await data(api('post', '/dispatches').send({ orderId: job.id, driverId: off.id }), 409);
  });

  it('assigns once, survives routing failure, publishes positions and updates the dashboard', async () => {
    const before = await data(api('get', '/dashboard'));
    const [first, second] = [await driver(3), await driver(4)];
    await vehicle(3, { driverId: first.id });
    await vehicle(4, { driverId: second.id });
    const job = await order();

    // Two dispatchers claim the same order at once: exactly one wins
    const claims = await Promise.all(
      [first, second].map((d) => api('post', '/dispatches').send({ orderId: job.id, driverId: d.id }))
    );
    expect(claims.filter((c) => c.status === 201)).toHaveLength(1);
    const winner = claims.find((c) => c.status === 201)!.body.data.driverId;

    const route = await prisma.route.findFirstOrThrow({ where: { organizationId: orgId, status: 'ACTIVE' } });
    expect((route.geometryJson as { straight: boolean }).straight).toBe(true);
    expect(await prisma.dispatch.count({ where: { orderId: job.id } })).toBe(1);

    // A busy driver cannot take a second order
    const next = await order();
    await data(api('post', '/dispatches').send({ orderId: next.id, driverId: winner }), 409);

    emit.mockClear();
    await simulateTick();
    expect(emit).toHaveBeenCalledWith(orgId, 'vehicle:location', expect.objectContaining({ position: expect.any(Array) }));

    // Move the start into the past so the trip finishes on the next tick
    await prisma.route.update({ where: { id: route.id }, data: { startedAt: new Date(Date.now() - 86_400_000) } });
    await simulateTick();
    expect((await data(api('get', `/orders/${job.id}`))).status).toBe('DELIVERED');
    expect((await notices('COMPLETED')).map((n) => n.relatedEntity)).toContain(`order:${job.id}`);

    const after = await data(api('get', '/dashboard'));
    expect(after.kpis.completedToday).toBe(before.kpis.completedToday + 1);
    expect(after.kpis.totalVehicles).toBe(before.kpis.totalVehicles + 2);
  });

  it('manages calendar events and derives entries from records', async () => {
    const at = new Date(Date.now() + 86_400_000).toISOString();
    const job = await order({ scheduledAt: at });
    const event = await data(
      api('post', '/calendar').send({ title: 'Briefing', category: 'GENERAL', startAt: at }), 201
    );
    const range = `/calendar?from=${new Date().toISOString()}&to=${new Date(Date.now() + 3 * 86_400_000).toISOString()}`;
    const ids = (await data(api('get', range))).map((e: { title: string; source: { id: string } | null }) => e.source?.id ?? e.title);
    expect(ids).toEqual(expect.arrayContaining([job.id, 'Briefing']));
    await data(api('patch', `/calendar/${event.id}`).send({ title: 'Moved', category: 'SHIFT', startAt: at }));
    await data(api('delete', `/calendar/${event.id}`));
    await data(api('delete', `/calendar/${event.id}`), 404);
  });

  it('raises a maintenance alert once per vehicle and date', async () => {
    const due = await vehicle(5, { maintenanceDueAt: new Date(Date.now() + 86_400_000).toISOString() });
    await detectMaintenanceDue();
    await detectMaintenanceDue();
    expect((await notices('MAINTENANCE')).filter((n) => n.relatedEntity === `vehicle:${due.id}`)).toHaveLength(1);
  });
});
