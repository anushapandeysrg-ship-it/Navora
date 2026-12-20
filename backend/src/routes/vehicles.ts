import { Router } from 'express';
import { Prisma, VehicleStatus, VehicleType } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../config/database.js';
import { authenticate } from '../middleware/authenticate.js';
import { AppError } from '../middleware/errorHandler.js';
import { assertIdle, audit, canManage, contains, handle, listQuery, page } from '../utils/crud.js';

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
      include: { driver: { select: { firstName: true, lastName: true } } },
    }),
    prisma.vehicle.count({ where }),
  ]);
  return page(items, total, q);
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
