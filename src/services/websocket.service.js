/**
 * WebSocket Real-time Log Streaming Service
 *
 * Provides live email log events to authenticated users via WebSocket.
 * Clients connect with a JWT token and receive real-time updates for:
 *   - email.queued
 *   - email.sent / email.delivered
 *   - email.bounced / email.failed
 *   - email.opened / email.clicked
 *   - email.complained
 *
 * Architecture:
 *   - Uses the `ws` library attached to the existing HTTP server.
 *   - JWT is validated on upgrade (query param `?token=<jwt>`).
 *   - Each authenticated connection is stored by userId.
 *   - Internal code calls `broadcast(userId, event)` to push events.
 *   - Redis Pub/Sub fans out across multiple API instances.
 *
 * Path: ws://host:port/ws/logs?token=<jwt>
 */

const { WebSocketServer } = require('ws');
const jwt = require('jsonwebtoken');
const config = require('../config');
const logger = require('../utils/logger');

/** Map<userId, Set<WebSocket>> */
const clients = new Map();

let wss = null;
let heartbeatInterval = null;

/**
 * Verify JWT from query string and return the decoded payload.
 * Returns null on any failure (expired, malformed, missing).
 */
const verifyToken = (token) => {
  if (!token) {return null;}
  try {
    return jwt.verify(token, config.jwt.accessSecret);
  } catch {
    return null;
  }
};

/**
 * Attach WebSocket server to an existing HTTP server.
 * Must be called once from server.js after `app.listen()`.
 */
const attach = (httpServer) => {
  wss = new WebSocketServer({
    server: httpServer,
    path: '/ws/logs',
    maxPayload: 4096, // clients should only send small control frames
  });

  wss.on('connection', (ws, req) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const token = url.searchParams.get('token');
    const decoded = verifyToken(token);

    if (!decoded || !decoded.id) {
      ws.close(4001, 'Unauthorized');
      return;
    }

    const userId = decoded.id;
    ws.userId = userId;
    ws.isAlive = true;

    // Register client
    if (!clients.has(userId)) {
      clients.set(userId, new Set());
    }
    clients.get(userId).add(ws);

    logger.info('WebSocket client connected', {
      userId,
      clientCount: clients.get(userId).size,
    });

    // Send welcome message
    ws.send(JSON.stringify({
      type: 'connected',
      message: 'Real-time log streaming active',
    }));

    // Pong handler for heartbeat
    ws.on('pong', () => {
      ws.isAlive = true;
    });

    // Handle incoming messages (for future: filter subscriptions)
    ws.on('message', (data) => {
      try {
        const msg = JSON.parse(data.toString());
        if (msg.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong' }));
        }
        // Future: handle subscription filters (e.g., specific domains, event types)
      } catch {
        // Ignore malformed messages
      }
    });

    ws.on('close', () => {
      const userSet = clients.get(userId);
      if (userSet) {
        userSet.delete(ws);
        if (userSet.size === 0) {
          clients.delete(userId);
        }
      }
      logger.info('WebSocket client disconnected', { userId });
    });

    ws.on('error', (err) => {
      logger.warn('WebSocket client error', { userId, error: err.message });
    });
  });

  // Heartbeat: ping every 30s, terminate dead connections
  heartbeatInterval = setInterval(() => {
    if (!wss) {return;}
    wss.clients.forEach((ws) => {
      if (!ws.isAlive) {
        const userSet = clients.get(ws.userId);
        if (userSet) {
          userSet.delete(ws);
          if (userSet.size === 0) {clients.delete(ws.userId);}
        }
        return ws.terminate();
      }
      ws.isAlive = false;
      ws.ping();
    });
  }, 30000);

  wss.on('close', () => {
    clearInterval(heartbeatInterval);
  });

  logger.info('WebSocket server attached at /ws/logs');
  return wss;
};

/**
 * Broadcast an event to all WebSocket connections for a given user.
 *
 * @param {string} userId - The user to notify
 * @param {object} event  - { type, data } payload
 */
const broadcast = (userId, event) => {
  if (!userId) {return;}
  const userSet = clients.get(userId);
  if (!userSet || userSet.size === 0) {return;}

  const payload = JSON.stringify(event);
  let delivered = 0;

  userSet.forEach((ws) => {
    if (ws.readyState === 1) { // WebSocket.OPEN
      ws.send(payload);
      delivered += 1;
    }
  });

  if (delivered > 0) {
    logger.debug('WebSocket broadcast', {
      userId,
      type: event.type,
      delivered,
    });
  }
};

/**
 * Broadcast an email log event to the owning user.
 * Convenience wrapper that formats the standard event shape.
 */
const broadcastEmailEvent = (userId, eventType, data) => {
  broadcast(userId, {
    type: eventType,
    timestamp: new Date().toISOString(),
    data,
  });
};

/**
 * Get current connection stats (for health/admin endpoints).
 */
const getStats = () => {
  let totalConnections = 0;
  clients.forEach((set) => {
    totalConnections += set.size;
  });
  return {
    activeUsers: clients.size,
    totalConnections,
  };
};

/**
 * Graceful shutdown — close all connections and the WSS.
 */
const close = () => {
  if (heartbeatInterval) {
    clearInterval(heartbeatInterval);
    heartbeatInterval = null;
  }
  if (wss) {
    wss.clients.forEach((ws) => {
      ws.close(1001, 'Server shutting down');
    });
    wss.close();
    wss = null;
  }
  clients.clear();
};

module.exports = {
  attach,
  broadcast,
  broadcastEmailEvent,
  getStats,
  close,
};
