import { Router } from 'express';
import { DriverStatus, Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../config/database.js';
import { authenticate } from '../middleware/authenticate.js';
import { AppError } from '../middleware/errorHandler.js';
import { notify } from '../services/notify.js';
import { assertIdle, audit, canManage, canOperate, contains, handle, listQuery, page } from '../utils/crud.js';

export const driversRouter = Router();
driversRouter.use(authenticate);

const text = z.string().trim().min(1).max(100);
const body = z.object({
  firstName: text,
  lastName: text,
  email: z.string().trim().email(),
  phone: text,
  licenseNumber: text,
});
const statusBody = z.object({ status: z.nativeEnum(DriverStatus) });
// INACTIVE lists deactivated drivers
const query = listQuery.extend({
  status: z.union([z.nativeEnum(DriverStatus), z.literal('INACTIVE')]).optional(),
});

async function findDriver(organizationId: string, id: string) {
  const driver = await prisma.driver.findFirst({ where: { id, organizationId, isActive: true } });
  if (!driver) throw new AppError('Driver not found', 404, 'NOT_FOUND');
  return driver;
}

driversRouter.get('/', handle(async (req) => {
  const q = query.parse(req.query);
  const where: Prisma.DriverWhereInput = {
    organizationId: req.user!.organizationId,
    isActive: q.status !== 'INACTIVE',
    status: q.status === 'INACTIVE' ? undefined : q.status,
    ...(q.search && {
      OR: ['firstName', 'lastName', 'email', 'licenseNumber'].map((f) => ({ [f]: contains(q.search!) })),
    }),
  };
  const [items, total] = await Promise.all([
    prisma.driver.findMany({
      where,
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
      skip: (q.page - 1) * q.limit,
      take: q.limit,
      include: { vehicle: { select: { plateNumber: true } } },
    }),
    prisma.driver.count({ where }),
  ]);
  return page(items, total, q);
}));

driversRouter.get('/:id', handle(async (req) => {
  const driver = await prisma.driver.findFirst({
    where: { id: req.params.id as string, organizationId: req.user!.organizationId },
    include: {
      vehicle: { select: { plateNumber: true, currentLatitude: true, currentLongitude: true } },
      dispatches: {
        orderBy: { assignedAt: 'desc' },
        take: 20,
        select: {
          id: true, status: true, assignedAt: true,
          order: { select: { orderNumber: true, customerName: true, status: true } },
        },
      },
    },
  });
  if (!driver) throw new AppError('Driver not found', 404, 'NOT_FOUND');
  return driver;
}));

driversRouter.post('/:id/activate', canManage, handle(async (req) => {
  const id = req.params.id as string;
  const { count } = await prisma.driver.updateMany({
    where: { id, organizationId: req.user!.organizationId, isActive: false },
    data: { isActive: true, status: 'OFF_DUTY' },
  });
  if (!count) throw new AppError('Driver not found', 404, 'NOT_FOUND');
  await audit(req, 'UPDATE', 'Driver', id, { isActive: true });
  return { id };
}));

driversRouter.post('/', canManage, handle(async (req) => {
  const data = body.parse(req.body);
  const driver = await prisma.driver.create({
    data: { ...data, organizationId: req.user!.organizationId },
  });
  await audit(req, 'CREATE', 'Driver', driver.id, data);
  return driver;
}, 201));

driversRouter.patch('/:id', canManage, handle(async (req) => {
  const data = body.partial().parse(req.body);
  const { id } = await findDriver(req.user!.organizationId, req.params.id as string);
  const driver = await prisma.driver.update({ where: { id }, data });
  await audit(req, 'UPDATE', 'Driver', id, data);
  return driver;
}));

driversRouter.patch('/:id/status', canOperate, handle(async (req) => {
  const data = statusBody.parse(req.body);
  const { id } = await findDriver(req.user!.organizationId, req.params.id as string);
  await assertIdle({ driverId: id });
  const driver = await prisma.driver.update({ where: { id }, data });
  if (driver.status === 'UNAVAILABLE') {
    await notify(driver.organizationId, {
      category: 'DRIVER_UNAVAILABLE', type: 'WARNING', relatedEntity: `driver:${id}`,
      title: `${driver.firstName} ${driver.lastName} is unavailable`, message: 'They will not be offered new orders.',
    });
  }
  await audit(req, 'DRIVER_STATUS_CHANGE', 'Driver', id, data);
  return driver;
}));

// Soft delete: history is kept, and the driver's vehicle is released.
driversRouter.delete('/:id', canManage, handle(async (req) => {
  const { id } = await findDriver(req.user!.organizationId, req.params.id as string);
  await assertIdle({ driverId: id });
  await prisma.$transaction([
    prisma.vehicle.updateMany({ where: { driverId: id, status: 'ASSIGNED' }, data: { status: 'ACTIVE' } }),
    prisma.vehicle.updateMany({ where: { driverId: id }, data: { driverId: null } }),
    prisma.driver.update({ where: { id }, data: { isActive: false, status: 'OFF_DUTY' } }),
  ]);
  await audit(req, 'DELETE', 'Driver', id);
  return { id };
}));
