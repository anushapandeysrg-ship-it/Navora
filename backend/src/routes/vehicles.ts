import { Router } from 'express';
import { Prisma, VehicleStatus, VehicleType } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../config/database.js';
import { authenticate } from '../middleware/authenticate.js';
import { AppError } from '../middleware/errorHandler.js';
import { assertIdle, audit, canManage, contains, handle, listQuery, optionalText, page } from '../utils/crud.js';

export const vehiclesRouter = Router();
vehiclesRouter.use(authenticate);

const text = z.string().trim().min(1).max(100);
const body = z.object({
  plateNumber: text,
  make: text,
  model: text,
  year: z.coerce.number().int().min(1980).max(2100),
  type: z.nativeEnum(VehicleType),
  capacityKg: z.coerce.number().positive().max(100_000),
  fuelType: optionalText,
  maintenanceDueAt: z.preprocess((v) => (v === '' ? null : v), z.coerce.date().nullish()),
  // ASSIGNED is derived from the driver assignment; RETIRED goes through DELETE.
  status: z.enum(['ACTIVE', 'IN_MAINTENANCE']).optional(),
  driverId: z.string().nullish().transform((v) => (v === '' ? null : v)),
});
const query = listQuery.extend({ status: z.nativeEnum(VehicleStatus).optional() });

async function findVehicle(organizationId: string, id: string) {
  const vehicle = await prisma.vehicle.findFirst({ where: { id, organizationId, isActive: true } });
  if (!vehicle) throw new AppError('Vehicle not found', 404, 'NOT_FOUND');
  return vehicle;
}

/** The driver must be active, in this organization and not holding another vehicle. */
async function checkDriver(organizationId: string, driverId: string, vehicleId?: string) {
  const driver = await prisma.driver.findFirst({
    where: { id: driverId, organizationId, isActive: true },
    include: { vehicle: true },
  });
  if (!driver) throw new AppError('Driver not found', 404, 'NOT_FOUND');
  if (driver.vehicle && driver.vehicle.id !== vehicleId) {
    throw new AppError(`Driver already has vehicle ${driver.vehicle.plateNumber}`, 409, 'DRIVER_TAKEN');
  }
}

function resolveStatus(status: VehicleStatus, hasDriver: boolean): VehicleStatus {
  if (status === 'IN_MAINTENANCE') return status;
  return hasDriver ? 'ASSIGNED' : 'ACTIVE';
}

vehiclesRouter.get('/', handle(async (req) => {
  const q = query.parse(req.query);
  const where: Prisma.VehicleWhereInput = {
    organizationId: req.user!.organizationId,
    // Retired vehicles are only listed when asked for
    isActive: q.status !== 'RETIRED',
    status: q.status,
    ...(q.search && {
      OR: ['plateNumber', 'make', 'model'].map((f) => ({ [f]: contains(q.search!) })),
    }),
  };
  const [items, total] = await Promise.all([
    prisma.vehicle.findMany({
      where,
      orderBy: { plateNumber: 'asc' },
      skip: (q.page - 1) * q.limit,
      take: q.limit,
      include: {
        driver: { select: { firstName: true, lastName: true } },
        dispatches: { where: { status: 'ACTIVE' }, select: { id: true } },
      },
    }),
    prisma.vehicle.count({ where }),
  ]);
  return page(items.map(({ dispatches, ...v }) => ({ ...v, inUse: dispatches.length > 0 })), total, q);
}));

vehiclesRouter.get('/:id', handle(async (req) => {
  const vehicle = await prisma.vehicle.findFirst({
    where: { id: req.params.id as string, organizationId: req.user!.organizationId },
    include: {
      driver: { select: { firstName: true, lastName: true, phone: true } },
      maintenance: { orderBy: { performedAt: 'desc' }, take: 20 },
    },
  });
  if (!vehicle) throw new AppError('Vehicle not found', 404, 'NOT_FOUND');

  // Utilization over the last 30 days
  const trips = await prisma.dispatch.findMany({
    where: { vehicleId: vehicle.id, status: 'COMPLETED', completedAt: { gte: new Date(Date.now() - 30 * 86_400_000) } },
    select: { completedAt: true, route: { select: { distanceKm: true } } },
  });
  return {
    ...vehicle,
    utilization: {
      trips: trips.length,
      distanceKm: Math.round(trips.reduce((sum, t) => sum + (t.route?.distanceKm ?? 0), 0) * 10) / 10,
      activeDays: new Set(trips.map((t) => t.completedAt!.toISOString().slice(0, 10))).size,
    },
  };
}));

const maintenanceBody = z.object({
  description: z.string().trim().min(1).max(300),
  cost: z.preprocess((v) => (v === '' ? null : v), z.coerce.number().min(0).nullish()),
  performedAt: z.coerce.date(),
  nextDueAt: z.preprocess((v) => (v === '' ? null : v), z.coerce.date().nullish()),
});

vehiclesRouter.post('/:id/maintenance', canManage, handle(async (req) => {
  const { nextDueAt, ...data } = maintenanceBody.parse(req.body);
  const { id } = await findVehicle(req.user!.organizationId, req.params.id as string);
  const record = await prisma.maintenanceRecord.create({ data: { ...data, vehicleId: id } });
  await prisma.vehicle.update({ where: { id }, data: { maintenanceDueAt: nextDueAt ?? null } });
  await audit(req, 'UPDATE', 'Vehicle', id, { maintenance: data.description });
  return record;
}, 201));

vehiclesRouter.post('/:id/activate', canManage, handle(async (req) => {
  const id = req.params.id as string;
  const { count } = await prisma.vehicle.updateMany({
    where: { id, organizationId: req.user!.organizationId, isActive: false },
    data: { isActive: true, status: 'ACTIVE' },
  });
  if (!count) throw new AppError('Vehicle not found', 404, 'NOT_FOUND');
  await audit(req, 'UPDATE', 'Vehicle', id, { isActive: true });
  return { id };
}));

vehiclesRouter.post('/', canManage, handle(async (req) => {
  const data = body.parse(req.body);
  const { organizationId } = req.user!;
  if (data.driverId) await checkDriver(organizationId, data.driverId);
  const vehicle = await prisma.vehicle.create({
    data: { ...data, organizationId, status: resolveStatus(data.status ?? 'ACTIVE', !!data.driverId) },
  });
  await audit(req, 'CREATE', 'Vehicle', vehicle.id, data);
  return vehicle;
}, 201));

vehiclesRouter.patch('/:id', canManage, handle(async (req) => {
  const data = body.partial().parse(req.body);
  const { organizationId } = req.user!;
  const current = await findVehicle(organizationId, req.params.id as string);
  const reassigned = data.driverId !== undefined && data.driverId !== current.driverId;
  if (reassigned || data.status === 'IN_MAINTENANCE') await assertIdle({ vehicleId: current.id });
  if (data.driverId) await checkDriver(organizationId, data.driverId, current.id);
  const driverId = data.driverId === undefined ? current.driverId : data.driverId;
  const vehicle = await prisma.vehicle.update({
    where: { id: current.id },
    data: { ...data, status: resolveStatus(data.status ?? current.status, !!driverId) },
  });
  await audit(req, 'UPDATE', 'Vehicle', current.id, data);
  return vehicle;
}));

vehiclesRouter.delete('/:id', canManage, handle(async (req) => {
  const { id } = await findVehicle(req.user!.organizationId, req.params.id as string);
  await assertIdle({ vehicleId: id });
  await prisma.vehicle.update({
    where: { id },
    data: { isActive: false, status: 'RETIRED', driverId: null },
  });
  await audit(req, 'DELETE', 'Vehicle', id);
  return { id };
}));
