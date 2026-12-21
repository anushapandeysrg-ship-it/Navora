import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/authenticate.js';
import { approveBatch, editBatch, generateBatches, getBatch, listBatches, rejectBatch } from '../services/batchService.js';
import { canManage, canOperate, handle } from '../utils/crud.js';

export const batchesRouter = Router();
batchesRouter.use(authenticate);

const id = z.string().min(1);
const params = z.object({
  pickupKm: z.number().min(0.5).max(20).optional(),
  dropoffKm: z.number().min(0.5).max(20).optional(),
  maxOrders: z.number().int().min(2).max(8).optional(),
  minSavingPct: z.number().min(0).max(90).optional(),
});
const edit = z.object({
  driverId: id.optional(),
  vehicleId: id.optional(),
  removeOrderIds: z.array(id).max(8).optional(),
}).refine((e) => e.driverId || e.vehicleId || e.removeOrderIds?.length, 'Nothing to change');

batchesRouter.get('/', handle((req) => {
  const { status } = z.object({ status: z.enum(['PROPOSED', 'APPROVED', 'REJECTED', 'CANCELLED']).optional() }).parse(req.query);
  return listBatches(req.user!.organizationId, status);
}));
// Creates proposals only. Nothing is dispatched until a manager approves.
batchesRouter.post('/generate', canOperate, handle((req) => generateBatches(req.user!.organizationId, req.user!.id, params.parse(req.body ?? {})), 201));
batchesRouter.get('/:id', handle((req) => getBatch(req.user!.organizationId, id.parse(req.params.id))));
batchesRouter.patch('/:id', canManage, handle((req) => editBatch(req.user!.organizationId, req.user!.id, id.parse(req.params.id), edit.parse(req.body))));
batchesRouter.post('/:id/approve', canManage, handle((req) => approveBatch(req.user!.organizationId, req.user!.id, id.parse(req.params.id))));
batchesRouter.post('/:id/reject', canManage, handle((req) => rejectBatch(req.user!.organizationId, req.user!.id, id.parse(req.params.id), z.object({ note: z.string().trim().max(300).optional() }).parse(req.body ?? {}).note)));
