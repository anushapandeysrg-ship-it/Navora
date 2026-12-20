import { randomBytes } from 'crypto';
import { Router } from 'express';
import { OrderPriority, OrderStatus, Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../config/database.js';
import { authenticate } from '../middleware/authenticate.js';
import { AppError } from '../middleware/errorHandler.js';
import { notify } from '../services/notify.js';
import { recordStatus } from '../services/orderHistory.js';
import { syncDispatch } from '../services/dispatchService.js';
import { audit, canOperate, contains, handle, listQuery, optionalText, page } from '../utils/crud.js';

export const ordersRouter = Router();
ordersRouter.use(authenticate);

/** Manual status changes. Assigning a driver goes through POST /dispatches. */
export const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ['CANCELLED'],
  ASSIGNED: ['PICKED_UP', 'DELAYED', 'PENDING', 'CANCELLED'],
  PICKED_UP: ['IN_TRANSIT', 'DELAYED', 'FAILED'],
  IN_TRANSIT: ['DELIVERED', 'DELAYED', 'FAILED'],
  DELAYED: ['IN_TRANSIT', 'DELIVERED', 'FAILED', 'CANCELLED'],
  FAILED: ['PENDING'],
  DELIVERED: [],
  CANCELLED: [],
};

const text = z.string().trim().min(1).max(200);
const lat = z.coerce.number().min(-90).max(90);
const lng = z.coerce.number().min(-180).max(180);
const body = z.object({
  customerName: text,
  customerPhone: optionalText,
  packageNotes: optionalText,
  pickupAddress: text,
  pickupLatitude: lat,
  pickupLongitude: lng,
  deliveryAddress: text,
  deliveryLatitude: lat,
  deliveryLongitude: lng,
  priority: z.nativeEnum(OrderPriority),
  weightKg: z.preprocess((v) => (v === '' ? null : v), z.coerce.number().positive().nullish()),
  scheduledAt: z.preprocess((v) => (v === '' ? null : v), z.coerce.date().nullish()),
});
const statusBody = z.object({
  status: z.nativeEnum(OrderStatus),
  failureReason: optionalText,
});
const query = listQuery.extend({
  status: z.nativeEnum(OrderStatus).optional(),
  priority: z.nativeEnum(OrderPriority).optional(),
  sort: z.enum(['newest', 'priority', 'schedule']).default('newest'),
});

const sorts: Record<string, Prisma.OrderOrderByWithRelationInput[]> = {
  newest: [{ createdAt: 'desc' }],
  // Postgres sorts enums in declaration order, so desc puts URGENT first
  priority: [{ priority: 'desc' }, { createdAt: 'desc' }],
  schedule: [{ scheduledAt: { sort: 'asc', nulls: 'last' } }],
};

async function findOrder(organizationId: string, id: string) {
  const order = await prisma.order.findFirst({ where: { id, organizationId } });
  if (!order) throw new AppError('Order not found', 404, 'NOT_FOUND');
  return order;
}

ordersRouter.get('/', handle(async (req) => {
  const q = query.parse(req.query);
  const where: Prisma.OrderWhereInput = {
    organizationId: req.user!.organizationId,
    status: q.status,
    priority: q.priority,
    ...(q.search && {
      OR: ['orderNumber', 'customerName', 'deliveryAddress'].map((f) => ({ [f]: contains(q.search!) })),
    }),
  };
  const [items, total] = await Promise.all([
    prisma.order.findMany({ where, orderBy: sorts[q.sort], skip: (q.page - 1) * q.limit, take: q.limit }),
    prisma.order.count({ where }),
  ]);
  return page(items, total, q);
}));

ordersRouter.get('/:id', handle(async (req) => {
  const order = await prisma.order.findFirst({
    where: { id: req.params.id as string, organizationId: req.user!.organizationId },
    include: {
      statusHistory: { orderBy: { createdAt: 'asc' } },
      dispatch: {
        select: {
          status: true,
          driver: { select: { firstName: true, lastName: true, phone: true } },
          vehicle: { select: { plateNumber: true, make: true, model: true } },
        },
      },
    },
  });
  if (!order) throw new AppError('Order not found', 404, 'NOT_FOUND');
  return order;
}));

ordersRouter.post('/', canOperate, handle(async (req) => {
  const data = body.parse(req.body);
  const order = await prisma.order.create({
    data: {
      ...data,
      organizationId: req.user!.organizationId,
      orderNumber: `ORD-${randomBytes(4).toString('hex').toUpperCase()}`,
    },
  });
  await recordStatus(order.id, 'PENDING', req.user!.email);
  await notify(order.organizationId, {
    category: 'NEW_ORDER', type: order.priority === 'URGENT' ? 'ALERT' : 'INFO', relatedEntity: `order:${order.id}`,
    title: `New order ${order.orderNumber}`, message: `${order.customerName} to ${order.deliveryAddress}`,
  });
  await audit(req, 'CREATE', 'Order', order.id, data);
  return order;
}, 201));

ordersRouter.patch('/:id', canOperate, handle(async (req) => {
  const data = body.partial().parse(req.body);
  const current = await findOrder(req.user!.organizationId, req.params.id as string);
  if (TRANSITIONS[current.status].length === 0) {
    throw new AppError('A delivered or cancelled order cannot be edited', 409, 'ORDER_CLOSED');
  }
  const order = await prisma.order.update({ where: { id: current.id }, data });
  await audit(req, 'UPDATE', 'Order', current.id, data);
  return order;
}));

ordersRouter.patch('/:id/status', canOperate, handle(async (req) => {
  const { status, failureReason } = statusBody.parse(req.body);
  const current = await findOrder(req.user!.organizationId, req.params.id as string);
  if (!TRANSITIONS[current.status].includes(status)) {
    throw new AppError(`Cannot change ${current.status} to ${status}`, 409, 'BAD_TRANSITION');
  }
  const order = await prisma.order.update({
    where: { id: current.id },
    data: {
      status,
      failureReason: status === 'FAILED' ? failureReason : null,
      ...(status === 'PICKED_UP' && { pickedUpAt: new Date() }),
      ...(status === 'DELIVERED' && { deliveredAt: new Date() }),
    },
  });
  await recordStatus(current.id, status, req.user!.email, failureReason);
  await syncDispatch(req.user!.organizationId, current.id, status);
  await audit(req, 'ORDER_STATUS_CHANGE', 'Order', current.id, { from: current.status, to: status });
  return order;
}));
