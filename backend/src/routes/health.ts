// =============================================================================
// routes/health.ts — Health check endpoint
// GET /api/v1/health
// =============================================================================

import { Router, Request, Response } from 'express';
import { prisma } from '../config/database.js';
import { sendSuccess } from '../utils/response.js';
import { logger } from '../utils/logger.js';

export const healthRouter = Router();

healthRouter.get('/', async (_req: Request, res: Response) => {
  const startTime = Date.now();
  
  let dbStatus: 'healthy' | 'unhealthy' = 'unhealthy';
  let dbLatencyMs: number | null = null;
  
  // Check database connectivity
  try {
    const dbStart = Date.now();
    await prisma.$queryRaw`SELECT 1`;
    dbLatencyMs = Date.now() - dbStart;
    dbStatus = 'healthy';
  } catch (err) {
    logger.warn('Health check: database unreachable', err);
  }

  const status = dbStatus === 'healthy' ? 'healthy' : 'degraded';
  const statusCode = status === 'healthy' ? 200 : 503;

  sendSuccess(
    res,
    {
      status,
      service: 'navora-backend',
      version: process.env.npm_package_version ?? '1.0.0',
      environment: process.env.NODE_ENV ?? 'development',
      uptime: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
      responseTimeMs: Date.now() - startTime,
      dependencies: {
        database: {
          status: dbStatus,
          latencyMs: dbLatencyMs,
        },
      },
    },
    'Service is ' + status,
    undefined,
    statusCode
  );
});
