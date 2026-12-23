import type { Server as HttpServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import jwt from 'jsonwebtoken';
import { ENV } from '../config/env.ts';

interface ClientMeta {
  ws: WebSocket;
  scheduleIds: Set<string>;
  userId?: string;
}

const clients = new Set<ClientMeta>();
let wss: WebSocketServer | null = null;

export function initWebSocketServer(server: HttpServer) {
  if (wss) return wss;
  wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const meta: ClientMeta = { ws, scheduleIds: new Set() };
    clients.add(meta);

    ws.send(JSON.stringify({ event: 'ws:connected', serverNow: Date.now() }));

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw));
        if (msg.type === 'subscribe:schedule' && typeof msg.scheduleId === 'string') {
          meta.scheduleIds.add(msg.scheduleId.slice(0, 80));
        } else if (msg.type === 'unsubscribe:schedule' && typeof msg.scheduleId === 'string') {
          meta.scheduleIds.delete(msg.scheduleId.slice(0, 80));
        } else if (msg.type === 'auth' && typeof msg.token === 'string') {
          try {
            const payload = jwt.verify(msg.token, ENV.JWT_SECRET) as { sub?: string };
            if (payload?.sub) meta.userId = payload.sub;
          } catch {
            // ignore invalid socket token
          }
        } else if (msg.type === 'ping') {
          ws.send(JSON.stringify({ event: 'pong', serverNow: Date.now() }));
        }
      } catch {
        // ignore malformed client messages
      }
    });

    ws.on('close', () => {
      clients.delete(meta);
    });

    ws.on('error', () => {
      clients.delete(meta);
    });
  });

  return wss;
}

export function broadcastScheduleEvent(scheduleId: string, event: string, payload: Record<string, any>) {
  const message = JSON.stringify({ event, scheduleId, serverNow: Date.now(), ...payload });
  for (const client of clients) {
    if (client.ws.readyState === WebSocket.OPEN && client.scheduleIds.has(scheduleId)) {
      client.ws.send(message);
    }
  }
}

export function sendUserNotificationEvent(userId: string, notification: Record<string, any>) {
  const message = JSON.stringify({ event: 'notification:new', notification, serverNow: Date.now() });
  for (const client of clients) {
    if (client.ws.readyState === WebSocket.OPEN && client.userId === userId) {
      client.ws.send(message);
    }
  }
}
