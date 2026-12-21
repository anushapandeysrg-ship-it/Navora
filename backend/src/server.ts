// =============================================================================
// server.ts — NAVORA Backend Entry Point
//
// Architecture decisions:
// - Express app is created in app.ts and imported here to separate server
//   binding from application logic (makes testing easier)
// - Socket.IO is attached to the HTTP server, not the Express app
// - Graceful shutdown handles SIGTERM/SIGINT to close DB connections cleanly
// =============================================================================

import './config/loadEnv.js';
import http from 'http';
import { app } from './app.js';
import { initializeSocket } from './sockets/index.js';
import { startSimulator } from './services/fleetService.js';
import { startRiskMonitor } from './services/riskService.js';
import { logger } from './utils/logger.js';
import { env } from './config/env.js';
import { prisma } from './config/database.js';

const PORT = env.BACKEND_PORT;

async function startServer(): Promise<void> {
  try {
    // Test database connection before accepting traffic
    await prisma.$connect();
    logger.info('✅ Database connection established');

    // Create HTTP server wrapping Express
    const httpServer = http.createServer(app);

    // Attach Socket.IO to the HTTP server
    initializeSocket(httpServer);
    const simulator = startSimulator();
    const riskMonitor = startRiskMonitor();

    // Start listening
    httpServer.listen(PORT, () => {
      logger.info(`🚀 NAVORA Backend running on port ${PORT}`);
      logger.info(`   Environment : ${env.NODE_ENV}`);
      logger.info(`   API base    : http://localhost:${PORT}/api/v1`);
      logger.info(`   Health check: http://localhost:${PORT}/api/v1/health`);
    });

    // ---------------------------------------------------------------------------
    // Graceful shutdown
    // ---------------------------------------------------------------------------
    const shutdown = async (signal: string) => {
      logger.info(`${signal} received — shutting down gracefully`);
      clearInterval(simulator);
      clearInterval(riskMonitor);
      httpServer.close(async () => {
        await prisma.$disconnect();
        logger.info('Database connection closed');
        process.exit(0);
      });
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));

  } catch (error) {
    logger.error('Failed to start server:', error);
    await prisma.$disconnect();
    process.exit(1);
  }
}

startServer();
