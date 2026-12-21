// =============================================================================
// routes/index.ts — Main API router (versioned at /api/v1)
// =============================================================================

import { Router } from 'express';
import { healthRouter } from './health.js';
import { calendarRouter } from './calendar.js';
import { authRouter } from './auth.js';
import { notificationsRouter } from './notifications.js';
import { copilotRouter } from './copilot.js';
import { dashboardRouter } from './dashboard.js';
import { dispatchesRouter } from './dispatches.js';
import { ordersRouter } from './orders.js';
import { vehiclesRouter } from './vehicles.js';
import { driversRouter } from './drivers.js';
import { riskRouter } from './risk.js';
import { batchesRouter } from './batches.js';

export const apiRouter = Router();

// Public routes
apiRouter.use('/health', healthRouter);
apiRouter.use('/auth', authRouter);

// Protected routes (each router applies authenticate itself)
apiRouter.use('/notifications', notificationsRouter);
apiRouter.use('/dashboard', dashboardRouter);
apiRouter.use('/calendar', calendarRouter);
apiRouter.use('/copilot', copilotRouter);
apiRouter.use('/dispatches', dispatchesRouter);
apiRouter.use('/orders', ordersRouter);
apiRouter.use('/vehicles', vehiclesRouter);
apiRouter.use('/drivers', driversRouter);
apiRouter.use('/risk', riskRouter);
apiRouter.use('/batches', batchesRouter);

// Protected routes will be added in Phase 3
// apiRouter.use('/users', authenticate, usersRouter);
// apiRouter.use('/drivers', authenticate, driversRouter);
// apiRouter.use('/vehicles', authenticate, vehiclesRouter);
// apiRouter.use('/orders', authenticate, ordersRouter);
// apiRouter.use('/dispatches', authenticate, dispatchesRouter);
