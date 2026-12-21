import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/database.js';
import { authenticate } from '../middleware/authenticate.js';
import {
  assignmentHistory, assignOrder, getOptions, rejectRecommendation, routeOptions,
} from '../services/dispatchService.js';
import { simulate } from '../services/simulationService.js';
import { explainDispatch, getFairness } from '../services/explainService.js';
import { getWeights, saveWeights, weightsSchema } from '../services/dispatchWeights.js';
import { getFleet, isSimulationRunning, setSimulationRunning } from '../services/fleetService.js';
import { canManage, canOperate, handle } from '../utils/crud.js';

export const dispatchesRouter = Router();
dispatchesRouter.use(authenticate);

const assignment = z.object({
  orderId: z.string().min(1),
  driverId: z.string().min(1),
  vehicleId: z.string().min(1).optional(),
  routeOption: z.number().int().min(0).max(3).optional(),
  via: z.literal('simulation').optional(),
  overrideReason: z.string().trim().max(300).optional(),
});
const simulation = z.object({
  orderId: z.string().min(1),
  candidates: z.array(z.object({ driverId: z.string().min(1), vehicleId: z.string().min(1).optional() })).min(1).max(5).optional(),
});
const rejection = assignment.pick({ orderId: true, driverId: true });
const orderId = z.string().min(1);

dispatchesRouter.get('/fleet', handle((req) => getFleet(req.user!.organizationId)));

dispatchesRouter.get('/simulation', handle(async (req) => ({
  running: await isSimulationRunning(req.user!.organizationId),
})));

dispatchesRouter.post('/simulation', canOperate, handle((req) =>
  setSimulationRunning(req.user!.organizationId, z.object({ running: z.boolean() }).parse(req.body).running)
));

// Read-only: compares assignments without changing anything
dispatchesRouter.post('/simulate', canOperate, handle((req) => {
  const { orderId, candidates } = simulation.parse(req.body);
  return simulate(req.user!.organizationId, orderId, candidates);
}));

// Read-only explanations, scoring rules and the fairness report
dispatchesRouter.get('/explain', canOperate, handle((req) => explainDispatch(req.user!.organizationId, orderId.parse(req.query.orderId))));
dispatchesRouter.get('/fairness', canOperate, handle((req) => {
  const { days } = z.object({ days: z.coerce.number().int().min(1).max(90).default(7) }).parse(req.query);
  return getFairness(req.user!.organizationId, days);
}));
dispatchesRouter.get('/weights', canOperate, handle((req) => getWeights(req.user!.organizationId)));
dispatchesRouter.put('/weights', canManage, handle((req) => saveWeights(req.user!.organizationId, req.user!.id, weightsSchema.parse(req.body))));
dispatchesRouter.post('/weights/reset', canManage, handle((req) => saveWeights(req.user!.organizationId, req.user!.id, null)));

dispatchesRouter.get('/options', canOperate, handle((req) =>
  getOptions(req.user!.organizationId, orderId.parse(req.query.orderId))
));

dispatchesRouter.get('/route-options', canOperate, handle((req) =>
  routeOptions(req.user!.organizationId, orderId.parse(req.query.orderId))
));

dispatchesRouter.get('/history', handle((req) =>
  assignmentHistory(req.user!.organizationId, orderId.parse(req.query.orderId))
));

// Assigns a pending order, or reassigns one that has not been picked up
dispatchesRouter.post('/', canOperate, handle((req) => {
  const { orderId, driverId, ...options } = assignment.parse(req.body);
  return assignOrder(req.user!.organizationId, req.user!.id, orderId, driverId, false, options);
}, 201));

dispatchesRouter.post('/reject', canOperate, handle(async (req) => {
  const data = rejection.parse(req.body);
  await rejectRecommendation(req.user!.organizationId, req.user!.id, data.orderId, data.driverId);
  return data;
}));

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
