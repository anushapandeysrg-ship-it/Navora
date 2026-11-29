// =============================================================================
// routes/auth.ts — Authentication routes
// POST /api/v1/auth/register
// POST /api/v1/auth/login
// POST /api/v1/auth/refresh
// GET  /api/v1/auth/me
// =============================================================================

import { Router } from 'express';
import { authController } from '../controllers/authController.js';
import { authenticate } from '../middleware/authenticate.js';
import { validateBody } from '../middleware/validate.js';
import { registerSchema, loginSchema } from '../validators/authValidator.js';

export const authRouter = Router();

// Public
authRouter.post('/register', validateBody(registerSchema), authController.register);
authRouter.post('/login', validateBody(loginSchema), authController.login);

// Protected
authRouter.get('/me', authenticate, authController.me);
