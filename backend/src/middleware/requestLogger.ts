// =============================================================================
// middleware/requestLogger.ts — HTTP request logger instance
// (The actual Morgan config is in app.ts)
// =============================================================================

import { logger } from '../utils/logger.js';

// Re-export a child logger for HTTP request context
export const requestLogger = logger.child({ component: 'http' });
