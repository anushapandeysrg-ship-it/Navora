// =============================================================================
// routes/index.ts — Main API router (versioned at /api/v1)
// =============================================================================

import { Router } from 'express';
import { healthRouter } from './health.js';
import { authRouter } from './auth.js';

export const apiRouter = Router();

// Public routes
apiRouter.use('/health', healthRouter);
apiRouter.use('/auth', authRouter);

// Protected routes will be added in Phase 3
// apiRouter.use('/users', authenticate, usersRouter);
// apiRouter.use('/drivers', authenticate, driversRouter);
// apiRouter.use('/vehicles', authenticate, vehiclesRouter);
// apiRouter.use('/orders', authenticate, ordersRouter);
// apiRouter.use('/dispatches', authenticate, dispatchesRouter);
