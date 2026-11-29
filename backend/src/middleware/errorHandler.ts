// =============================================================================
// middleware/errorHandler.ts — Global Express error handler
//
// Catches all errors thrown in route handlers (via next(err))
// and returns a consistent ApiError response.
// =============================================================================

import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';
import { logger } from '../utils/logger.js';
import { sendError } from '../utils/response.js';

// Custom application error class
export class AppError extends Error {
  constructor(
    public message: string,
    public statusCode: number = 500,
    public code?: string,
    public details?: unknown
  ) {
    super(message);
    this.name = 'AppError';
    Error.captureStackTrace(this, this.constructor);
  }
}

export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _next: NextFunction
): void {
  logger.error(`Error on ${req.method} ${req.path}:`, {
    message: err.message,
    stack: err.stack,
  });

  // Zod validation errors
  if (err instanceof ZodError) {
    sendError(res, 422, 'Validation failed', err.issues, 'VALIDATION_ERROR');
    return;
  }

  // Custom application errors
  if (err instanceof AppError) {
    sendError(res, err.statusCode, err.message, err.details, err.code);
    return;
  }

  // Prisma: unique constraint violation
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      const fields = (err.meta?.target as string[])?.join(', ');
      sendError(res, 409, `A record with this ${fields} already exists`, undefined, 'DUPLICATE_ENTRY');
      return;
    }
    if (err.code === 'P2025') {
      sendError(res, 404, 'Record not found', undefined, 'NOT_FOUND');
      return;
    }
    sendError(res, 400, 'Database operation failed', undefined, `DB_${err.code}`);
    return;
  }

  // Fallback: 500 internal error (don't leak internal details in production)
  sendError(
    res,
    500,
    process.env.NODE_ENV === 'production' ? 'Internal server error' : err.message,
    process.env.NODE_ENV !== 'production' ? err.stack : undefined,
    'INTERNAL_ERROR'
  );
}
