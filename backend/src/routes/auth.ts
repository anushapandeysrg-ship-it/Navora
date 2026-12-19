// =============================================================================
// routes/auth.ts — Authentication routes
// POST /api/v1/auth/register
// POST /api/v1/auth/login
// POST /api/v1/auth/refresh
// GET  /api/v1/auth/me
// =============================================================================

import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { authController } from '../controllers/authController.js';
import { authenticate } from '../middleware/authenticate.js';
import { validateBody } from '../middleware/validate.js';
import { registerSchema, loginSchema } from '../validators/authValidator.js';

export const authRouter = Router();

// Slows password guessing and sign-up spam
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'Too many attempts. Try again in a few minutes.' },
});

// Public
authRouter.post('/register', limiter, validateBody(registerSchema), authController.register);
authRouter.post('/login', limiter, validateBody(loginSchema), authController.login);

// Protected
authRouter.get('/me', authenticate, authController.me);
