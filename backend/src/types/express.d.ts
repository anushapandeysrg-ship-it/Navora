// =============================================================================
// types/express.d.ts — Augment Express Request with authenticated user
// =============================================================================

import { UserRole } from '@prisma/client';

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        organizationId: string;
        email: string;
        role: UserRole;
      };
    }
  }
}

export {};
