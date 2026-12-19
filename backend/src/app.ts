// =============================================================================
// app.ts — Express Application Configuration
//
// Separated from server.ts so the app can be imported in tests without
// binding to a port.
// =============================================================================

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import compression from 'compression';
import { env } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { notFoundHandler } from './middleware/notFoundHandler.js';
import { requestLogger } from './middleware/requestLogger.js';
import { apiRouter } from './routes/index.js';

export const app = express();

// One reverse proxy in front in production, so rate limits see the real client IP
if (env.NODE_ENV === 'production') app.set('trust proxy', 1);

// ---------------------------------------------------------------------------
// Security middleware
// ---------------------------------------------------------------------------
app.use(helmet({
  crossOriginEmbedderPolicy: false, // Needed for Leaflet maps
}));

// ---------------------------------------------------------------------------
// CORS — Allow frontend origin
// ---------------------------------------------------------------------------
app.use(cors({
  origin: env.CORS_ORIGIN,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

// ---------------------------------------------------------------------------
// Body parsing
// ---------------------------------------------------------------------------
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// ---------------------------------------------------------------------------
// Compression
// ---------------------------------------------------------------------------
app.use(compression());

// ---------------------------------------------------------------------------
// HTTP request logging (Morgan format, piped through Winston)
// ---------------------------------------------------------------------------
app.use(morgan('combined', {
  stream: { write: (message) => requestLogger.http(message.trim()) },
  skip: (req) => req.url === '/api/v1/health', // Don't log health checks
}));

// ---------------------------------------------------------------------------
// API Routes — versioned under /api/v1
// ---------------------------------------------------------------------------
app.use('/api/v1', apiRouter);

// ---------------------------------------------------------------------------
// 404 and global error handlers (must be last)
// ---------------------------------------------------------------------------
app.use(notFoundHandler);
app.use(errorHandler);
