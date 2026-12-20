import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { authenticate, requireRoles } from '../middleware/authenticate.js';
import { validateBody } from '../middleware/validate.js';
import {
  listNotifications,
  markAllNotificationsRead,
  setNotificationRead,
} from '../services/notificationService.js';
import { sendSuccess } from '../utils/response.js';

export const notificationsRouter = Router();

notificationsRouter.use(authenticate);

// Read state is shared across the organization, so viewers cannot change it.
const canUpdate = requireRoles('ADMIN', 'OPERATIONS_MANAGER', 'DISPATCHER');
const updateSchema = z.object({ isRead: z.boolean() });

const handle =
  (fn: (req: Request) => Promise<unknown>) =>
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      sendSuccess(res, await fn(req));
    } catch (err) {
      next(err);
    }
  };

notificationsRouter.get('/', handle((req) => {
  const { category, unread } = z.object({ category: z.string().max(40).optional(), unread: z.enum(['true']).optional() }).parse(req.query);
  return listNotifications(req.user!.organizationId, category, unread === 'true');
}));

notificationsRouter.post(
  '/read-all',
  canUpdate,
  handle((req) => markAllNotificationsRead(req.user!.organizationId))
);

notificationsRouter.patch(
  '/:id',
  canUpdate,
  validateBody(updateSchema),
  handle((req) => setNotificationRead(req.user!.organizationId, req.params.id as string, req.body.isRead))
);
