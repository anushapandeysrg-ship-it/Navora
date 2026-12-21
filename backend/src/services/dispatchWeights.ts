// Per-organization dispatch scoring weights. Stored as JSON on the organization;
// null means the defaults. Weights only rank drivers who already passed the hard
// eligibility checks, they can never make an ineligible driver assignable.
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../config/database.js';
import { DEFAULT_WEIGHTS, DispatchWeights } from './matching.js';

export const weightsSchema = z
  .object({
    distance: z.number().int().min(0).max(100),
    record: z.number().int().min(0).max(100),
    capacity: z.number().int().min(0).max(100),
    deadline: z.number().int().min(0).max(100),
    fairness: z.number().int().min(0).max(100),
  })
  .refine((w) => w.distance + w.record + w.capacity + w.deadline + w.fairness === 100, 'Weights must add up to 100');

/** Falls back to the defaults if the stored value is missing or invalid */
export function parseWeights(value: unknown): DispatchWeights {
  const parsed = weightsSchema.safeParse(value);
  return parsed.success ? parsed.data : DEFAULT_WEIGHTS;
}

export async function getWeights(organizationId: string): Promise<DispatchWeights> {
  const org = await prisma.organization.findUniqueOrThrow({ where: { id: organizationId }, select: { dispatchWeights: true } });
  return parseWeights(org.dispatchWeights);
}

export async function saveWeights(organizationId: string, userId: string, next: DispatchWeights | null) {
  const before = await getWeights(organizationId);
  await prisma.organization.update({
    where: { id: organizationId },
    data: { dispatchWeights: next ? { ...next } : Prisma.DbNull },
  });
  await prisma.auditLog.create({
    data: {
      organizationId, userId, action: 'UPDATE', entityType: 'DispatchWeights', entityId: organizationId,
      oldData: before as object, newData: (next ?? DEFAULT_WEIGHTS) as object,
    },
  });
  return getWeights(organizationId);
}
