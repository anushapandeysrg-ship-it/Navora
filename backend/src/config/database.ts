// =============================================================================
// config/database.ts — Prisma Client Singleton
//
// Using a singleton pattern prevents Prisma from creating multiple connection
// pools during hot reload in development.
// =============================================================================

import { PrismaClient } from '@prisma/client';
import { env } from './env.js';

// Augment NodeJS global to cache the Prisma instance during development hot reload
declare global {
  // eslint-disable-next-line no-var
  var __prisma: PrismaClient | undefined;
}

function createPrismaClient(): PrismaClient {
  return new PrismaClient({
    log: env.NODE_ENV === 'development'
      ? ['query', 'info', 'warn', 'error']
      : ['warn', 'error'],
  });
}

// In development, reuse the existing instance across hot reloads
// In production, always create a fresh instance
export const prisma = env.NODE_ENV === 'development'
  ? (global.__prisma ?? (global.__prisma = createPrismaClient()))
  : createPrismaClient();
