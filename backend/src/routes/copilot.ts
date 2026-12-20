import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { authenticate } from '../middleware/authenticate.js';
import { chat } from '../services/copilotService.js';
import { assignOrder } from '../services/dispatchService.js';
import { audit, canManage, handle } from '../utils/crud.js';

export const copilotRouter = Router();
copilotRouter.use(authenticate);

const limit = (max: number, windowMs: number, key: (userId: string) => string, error: string) =>
  rateLimit({
    limit: max, windowMs, standardHeaders: true, legacyHeaders: false,
    keyGenerator: (req) => key(req.user!.id),
    message: { success: false, error },
  });
// The demo login is public, so protect the free AI quota per user and overall
const perUser = limit(15, 15 * 60_000, (id) => id, 'Message limit reached. Try again in a few minutes.');
const perDay = limit(200, 24 * 60 * 60_000, () => 'all', 'The daily Copilot limit has been reached.');

const conversation = z.object({
  messages: z
    .array(z.object({ role: z.enum(['user', 'model']), text: z.string().min(1).max(4000) }))
    .min(1)
    .max(12),
});
const assignment = z.object({ orderId: z.string().min(1), driverId: z.string().min(1) });

copilotRouter.post('/chat', perUser, perDay, handle((req) =>
  chat(req.user!.organizationId, conversation.parse(req.body).messages)
));

// Runs only when a manager clicks Confirm; the model cannot call this
copilotRouter.post('/confirm', canManage, handle(async (req) => {
  const { orderId, driverId } = assignment.parse(req.body);
  await assignOrder(req.user!.organizationId, req.user!.id, orderId, driverId, true);
  await audit(req, 'AI_ACTION_EXECUTED', 'Order', orderId, { driverId });
  return { orderId, driverId };
}, 201));
