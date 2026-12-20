// Shared helpers for the organization-scoped CRUD routers.
import { Request, Response, NextFunction } from 'express';
import { AuditAction, Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../config/database.js';
import { requireRoles } from '../middleware/authenticate.js';
import { AppError } from '../middleware/errorHandler.js';
import { sendSuccess } from './response.js';

export const canManage = requireRoles('ADMIN', 'OPERATIONS_MANAGER');
export const canOperate = requireRoles('ADMIN', 'OPERATIONS_MANAGER', 'DISPATCHER');

/** Async route wrapper: sends the result, forwards errors. */
export const handle =
  (fn: (req: Request) => Promise<unknown>, status = 200) =>
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      sendSuccess(res, await fn(req), undefined, undefined, status);
    } catch (err) {
      next(err);
    }
  };

export const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  search: z.string().trim().max(100).optional(),
});

export const page = <T>(items: T[], total: number, q: { page: number; limit: number }) => ({
  items,
  total,
  page: q.page,
  totalPages: Math.max(1, Math.ceil(total / q.limit)),
});

export const contains = (value: string) => ({ contains: value, mode: 'insensitive' as const });

/** Optional text field: an empty string clears it. */
export const optionalText = z
  .string()
  .trim()
  .max(500)
  .nullish()
  .transform((v) => (v === '' ? null : v));

/** Blocks changes to a driver or vehicle that is out on a delivery. */
export async function assertIdle(where: { driverId: string } | { vehicleId: string }) {
  if (await prisma.dispatch.findFirst({ where: { ...where, status: 'ACTIVE' } })) {
    throw new AppError('This is on an active delivery. Finish or fail the order first.', 409, 'ON_DELIVERY');
  }
}

export function audit(
  req: Request,
  action: AuditAction,
  entityType: string,
  entityId: string,
  newData?: unknown
) {
  return prisma.auditLog.create({
    data: {
      organizationId: req.user!.organizationId,
      userId: req.user!.id,
      action,
      entityType,
      entityId,
      newData: newData as Prisma.InputJsonValue | undefined,
    },
  });
}
