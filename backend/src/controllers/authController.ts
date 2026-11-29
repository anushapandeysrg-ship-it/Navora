// =============================================================================
// controllers/authController.ts — HTTP handlers for auth routes
// =============================================================================

import { Request, Response, NextFunction } from 'express';
import { authService } from '../services/authService.js';
import { sendSuccess, sendCreated } from '../utils/response.js';
import { prisma } from '../config/database.js';
import { AppError } from '../middleware/errorHandler.js';
import type { RegisterInput, LoginInput } from '../validators/authValidator.js';

export const authController = {
  async register(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await authService.register(req.body as RegisterInput);
      sendCreated(res, result, 'Account created successfully');
    } catch (err) {
      next(err);
    }
  },

  async login(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await authService.login(req.body as LoginInput);
      sendSuccess(res, result, 'Login successful');
    } catch (err) {
      next(err);
    }
  },

  async me(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
      }

      const user = await prisma.user.findUnique({
        where: { id: req.user.id },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          role: true,
          status: true,
          avatarUrl: true,
          lastLoginAt: true,
          createdAt: true,
          organization: {
            select: { id: true, name: true, slug: true, logoUrl: true },
          },
        },
      });

      if (!user) {
        throw new AppError('User not found', 404, 'NOT_FOUND');
      }

      sendSuccess(res, user);
    } catch (err) {
      next(err);
    }
  },
};
