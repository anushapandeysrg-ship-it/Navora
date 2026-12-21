import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/authenticate.js';
import {
  assessOrganization, getOrderRisk, getRiskSettings, getRiskSummary, runRiskCheck, updateRiskSettings,
} from '../services/riskService.js';
import { canManage, canOperate, handle } from '../utils/crud.js';

export const riskRouter = Router();
riskRouter.use(authenticate);

const level = z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);
const filters = z.object({
  level: level.optional(),
  status: z.string().max(20).optional(),
  search: z.string().trim().max(80).optional(),
});
const settings = z.object({
  intervalMin: z.number().int().min(1).max(60).optional(),
  notifyLevel: level.optional(),
}).refine((s) => s.intervalMin !== undefined || s.notifyLevel !== undefined, 'Nothing to change');

// Everything below is calculated by the backend from live data
riskRouter.get('/orders', handle(async (req) => {
  const { level: wanted, status, search } = filters.parse(req.query);
  const needle = search?.toLowerCase();
  return (await assessOrganization(req.user!.organizationId)).filter((r) =>
    (!wanted || r.level === wanted) && (!status || r.status === status) &&
    (!needle || `${r.orderNumber} ${r.customerName}`.toLowerCase().includes(needle)));
}));

riskRouter.get('/summary', handle((req) => {
  const { days } = z.object({ days: z.coerce.number().int().min(1).max(30).default(7) }).parse(req.query);
  return getRiskSummary(req.user!.organizationId, days);
}));

riskRouter.get('/settings', handle((req) => getRiskSettings(req.user!.organizationId)));
riskRouter.patch('/settings', canManage, handle((req) => updateRiskSettings(req.user!.organizationId, req.user!.id, settings.parse(req.body))));
riskRouter.post('/refresh', canOperate, handle((req) => runRiskCheck(req.user!.organizationId)));
riskRouter.get('/orders/:id', handle((req) => getOrderRisk(req.user!.organizationId, z.string().min(1).parse(req.params.id))));

