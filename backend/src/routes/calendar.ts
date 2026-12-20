import { Request, Router } from 'express';
import { EventCategory } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../config/database.js';
import { authenticate } from '../middleware/authenticate.js';
import { AppError } from '../middleware/errorHandler.js';
import { listEntries } from '../services/calendarService.js';
import { canOperate, handle, optionalText } from '../utils/crud.js';

export const calendarRouter = Router();
calendarRouter.use(authenticate);

const range = z
  .object({ from: z.coerce.date(), to: z.coerce.date() })
  .refine((r) => r.to > r.from && r.to.getTime() - r.from.getTime() <= 62 * 86_400_000, 'Choose a range of up to two months');

const optionalId = z.string().nullish().transform((v) => (v === '' ? null : v));
const body = z.object({
  title: z.string().trim().min(1).max(120),
  category: z.nativeEnum(EventCategory),
  startAt: z.coerce.date(),
  endAt: z.preprocess((v) => (v === '' ? null : v), z.coerce.date().nullish()),
  notes: optionalText,
  driverId: optionalId,
  vehicleId: optionalId,
});

/** Linked records must belong to the caller, and an event cannot end before it starts. */
async function validate(req: Request, data: z.infer<typeof body>) {
  const { organizationId } = req.user!;
  if (data.endAt && data.endAt < data.startAt) throw new AppError('The end is before the start', 422, 'BAD_RANGE');
  if (data.driverId && !(await prisma.driver.findFirst({ where: { id: data.driverId, organizationId } }))) {
    throw new AppError('Driver not found', 404, 'NOT_FOUND');
  }
  if (data.vehicleId && !(await prisma.vehicle.findFirst({ where: { id: data.vehicleId, organizationId } }))) {
    throw new AppError('Vehicle not found', 404, 'NOT_FOUND');
  }
}

async function ownEvent(req: Request) {
  const event = await prisma.calendarEvent.findFirst({
    where: { id: req.params.id as string, organizationId: req.user!.organizationId },
  });
  if (!event) throw new AppError('Event not found', 404, 'NOT_FOUND');
  return event;
}

calendarRouter.get('/', handle((req) => {
  const { from, to } = range.parse(req.query);
  return listEntries(req.user!.organizationId, from, to);
}));

calendarRouter.post('/', canOperate, handle(async (req) => {
  const data = body.parse(req.body);
  await validate(req, data);
  return prisma.calendarEvent.create({ data: { ...data, organizationId: req.user!.organizationId } });
}, 201));

calendarRouter.patch('/:id', canOperate, handle(async (req) => {
  const data = body.parse(req.body);
  const { id } = await ownEvent(req);
  await validate(req, data);
  return prisma.calendarEvent.update({ where: { id }, data });
}));

calendarRouter.delete('/:id', canOperate, handle(async (req) => {
  const { id } = await ownEvent(req);
  await prisma.calendarEvent.delete({ where: { id } });
  return { id };
}));
