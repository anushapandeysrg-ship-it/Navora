// Socket.IO server. Clients authenticate with their JWT and are placed in their
// own organization's room; they cannot choose a room.
import { Server as HttpServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

let io: SocketIOServer | undefined;

export function initializeSocket(httpServer: HttpServer): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    cors: { origin: env.CORS_ORIGIN, methods: ['GET', 'POST'], credentials: true },
  });

  io.use((socket, next) => {
    try {
      const payload = jwt.verify(String(socket.handshake.auth.token), env.JWT_SECRET) as { orgId: string };
      socket.data.orgId = payload.orgId;
      next();
    } catch {
      next(new Error('Authentication required'));
    }
  });

  io.on('connection', (socket) => {
    void socket.join(`org:${socket.data.orgId}`);
  });

  logger.info('✅ Socket.IO initialized');
  return io;
}

/** Does nothing when there is no socket server, as in tests. */
export function emitToOrg(organizationId: string, event: string, payload?: unknown) {
  io?.to(`org:${organizationId}`).emit(event, payload);
}
