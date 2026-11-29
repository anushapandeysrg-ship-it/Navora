// =============================================================================
// middleware/notFoundHandler.ts — 404 handler for unmatched routes
// =============================================================================

import { Request, Response } from 'express';
import { sendError } from '../utils/response.js';

export function notFoundHandler(req: Request, res: Response): void {
  sendError(res, 404, `Route ${req.method} ${req.path} not found`, undefined, 'NOT_FOUND');
}
