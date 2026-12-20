import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/database.js';
import { authenticate } from '../middleware/authenticate.js';
import { assignOrder, findCandidates } from '../services/dispatchService.js';
import { getFleet } from '../services/fleetService.js';
import { canOperate, handle } from '../utils/crud.js';

export const dispatchesRouter = Router();
dispatchesRouter.use(authenticate);

const assignment = z.object({ orderId: z.string().min(1), driverId: z.string().min(1) });

dispatchesRouter.get('/fleet', handle((req) => getFleet(req.user!.organizationId)));

dispatchesRouter.get('/candidates', canOperate, handle((req) =>
  findCandidates(req.user!.organizationId, z.string().parse(req.query.orderId))
));

dispatchesRouter.post('/', canOperate, handle((req) => {
  const { orderId, driverId } = assignment.parse(req.body);
  return assignOrder(req.user!.organizationId, req.user!.id, orderId, driverId);
}, 201));

dispatchesRouter.get('/', handle((req) =>
  prisma.dispatch.findMany({
    where: { organizationId: req.user!.organizationId },
    orderBy: { assignedAt: 'desc' },
    take: 20,
    select: {
      id: true, status: true, assignedAt: true,
      order: { select: { orderNumber: true, customerName: true } },
      driver: { select: { firstName: true, lastName: true } },
      route: { select: { distanceKm: true, durationMin: true } },
    },
  })
));
