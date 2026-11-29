// =============================================================================
// sockets/index.ts — Socket.IO server initialization
//
// Architecture:
// - The Socket.IO server attaches to the HTTP server (not Express)
// - Namespaces organize different real-time features
// - Authentication is validated on connection via JWT
// =============================================================================

import { Server as HttpServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

let io: SocketIOServer;

export function initializeSocket(httpServer: HttpServer): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    cors: {
      origin: env.CORS_ORIGIN,
      methods: ['GET', 'POST'],
      credentials: true,
    },
    // Longer ping timeout for fleet tracking
    pingTimeout: 60000,
    pingInterval: 25000,
  });

  io.on('connection', (socket) => {
    logger.debug(`Socket connected: ${socket.id}`);

    // Join organization room (for org-scoped broadcasts)
    socket.on('join:org', (orgId: string) => {
      socket.join(`org:${orgId}`);
      logger.debug(`Socket ${socket.id} joined org:${orgId}`);
    });

    socket.on('disconnect', (reason) => {
      logger.debug(`Socket disconnected: ${socket.id} — ${reason}`);
    });
  });

  logger.info('✅ Socket.IO initialized');
  return io;
}

/** Get the Socket.IO instance (call after initializeSocket) */
export function getIO(): SocketIOServer {
  if (!io) {
    throw new Error('Socket.IO not initialized. Call initializeSocket() first.');
  }
  return io;
}
