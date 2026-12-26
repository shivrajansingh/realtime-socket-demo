import { randomUUID } from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server } from 'socket.io';
import {
  MAX_AUTHOR_LENGTH,
  MAX_MESSAGE_LENGTH,
  clearHistory,
  createHistoryStore,
  normalizeText,
  runCommand,
} from '../public/shared/commands.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const PUBLIC_DIR = path.resolve(__dirname, '..', 'public');
export const GREETING = 'Hey there! Connected to the Socket.IO server.';

const RATE_WINDOW_MS = 10_000;
const MAX_CHAT_PER_WINDOW = 15;
const MAX_COMMANDS_PER_WINDOW = 20;

export function parseOrigins(value) {
  return String(value ?? '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

function createRateLimiter(limit, windowMs = RATE_WINDOW_MS) {
  let windowStart = Date.now();
  let count = 0;

  return () => {
    const now = Date.now();
    if (now - windowStart >= windowMs) {
      windowStart = now;
      count = 0;
    }
    count += 1;
    return count <= limit;
  };
}

function securityHeaders(_req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
}

export function createRealtimeServer(options = {}) {
  const corsOrigin = options.corsOrigin ?? process.env.CORS_ORIGIN ?? '';
  const socketUrl = String(options.socketUrl ?? process.env.SOCKET_SERVER_URL ?? '')
    .trim()
    .replace(/\/+$/, '');
  const publicDir = options.publicDir ?? PUBLIC_DIR;
  const origins = parseOrigins(corsOrigin);

  const app = express();
  app.disable('x-powered-by');

  const httpServer = http.createServer(app);
  const io = new Server(httpServer, {
    maxHttpBufferSize: 100_000,
    ...(origins.length > 0 ? { cors: { origin: origins, methods: ['GET', 'POST'] } } : {}),
  });
  const store = createHistoryStore();

  app.use(securityHeaders);

  app.get('/healthz', (_req, res) => {
    res.json({
      status: 'ok',
      clients: io.engine.clientsCount,
      uptimeSeconds: Math.round(process.uptime()),
    });
  });

  app.get('/config.js', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.type('application/javascript').send(
      `window.__REALTIME_SOCKET_DEMO_CONFIG__ = ${JSON.stringify({ socketUrl, live: true })};\n`,
    );
  });

  app.use(express.static(publicDir, { dotfiles: 'ignore', extensions: ['html'] }));

  app.use((_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  io.on('connection', (socket) => {
    const allowChat = createRateLimiter(MAX_CHAT_PER_WINDOW);
    const allowCommand = createRateLimiter(MAX_COMMANDS_PER_WINDOW);

    socket.emit('thetest', { description: GREETING });

    socket.on('onclick', (payload) => {
      const title = normalizeText(payload?.title, 60);
      socket.emit('message', {
        text: title ? `Click acknowledged by the server: ${title}` : 'Click acknowledged by the server.',
      });
    });

    socket.on('onCommand', (rawCommand) => {
      if (!allowCommand()) {
        socket.emit('command_response', {
          type: 'text',
          text: 'Too many commands in a short time. Please wait a few seconds.',
        });
        return;
      }
      socket.emit('command_response', runCommand(store, socket.id, rawCommand));
    });

    socket.on('chat:message', (payload) => {
      const text = normalizeText(payload?.text, MAX_MESSAGE_LENGTH);
      if (!text) return;
      if (!allowChat()) {
        socket.emit('message', { text: 'Too many messages in a short time. Please wait a few seconds.' });
        return;
      }
      const author = normalizeText(payload?.author, MAX_AUTHOR_LENGTH) || 'Guest';
      const clientId = normalizeText(payload?.clientId, 64);
      io.emit('chat:message', {
        id: randomUUID(),
        clientId,
        author,
        text,
        sentAt: new Date().toISOString(),
      });
    });

    socket.on('disconnect', () => {
      clearHistory(store, socket.id);
    });
  });

  return { app, httpServer, io, store };
}
