import http from 'http';
import path from 'path';
import fs from 'fs';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { createServer as createViteServer } from 'vite';
import { ENV } from './backend/config/env.ts';
import { connectDatabase } from './backend/config/db.ts';
import { seedDatabaseIfEmpty } from './backend/config/seed.ts';
import { initWebSocketServer } from './backend/utils/ws.ts';
import { startReservationSweeper } from './backend/services/reservationService.ts';
import authRoutes from './backend/routes/authRoutes.ts';
import busRoutes from './backend/routes/busRoutes.ts';
import offerRoutes from './backend/routes/offerRoutes.ts';
import bookingRoutes from './backend/routes/bookingRoutes.ts';
import adminRoutes from './backend/routes/adminRoutes.ts';

async function bootstrap() {
  const db = await connectDatabase();
  await seedDatabaseIfEmpty();
  startReservationSweeper();

  const app = express();
  app.set('trust proxy', 1);

  // Explicit CORS allowlist (never wildcard with credentials)
  const allowedOrigins = new Set([
    ...ENV.CORS_ORIGINS,
    ...(ENV.APP_URL ? [ENV.APP_URL] : []),
    `http://localhost:${ENV.PORT}`,
    `http://127.0.0.1:${ENV.PORT}`,
  ]);

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          callback(null, true);
          return;
        }
        if (allowedOrigins.has(origin) || ENV.NODE_ENV !== 'production') {
          callback(null, true);
          return;
        }
        callback(new Error('Origin not allowed by CORS'));
      },
      credentials: true,
    })
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '4mb' }));

  // Public health check (reports database connection mode cleanly without secrets)
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'BusGo API',
      databaseMode: db.mode,
      serverNow: new Date().toISOString(),
    });
  });

  // Mount API routes
  app.use('/api/auth', authRoutes);
  app.use('/api/buses', busRoutes);
  app.use('/api/offers', offerRoutes);
  app.use('/api/bookings', bookingRoutes);
  app.use('/api/admin', adminRoutes);

  // Mount Vite middleware in dev, or serve static dist/ in production
  const distDir = path.resolve(process.cwd(), 'dist');
  const isProd = ENV.NODE_ENV === 'production' && fs.existsSync(path.join(distDir, 'index.html'));

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Centralized error handler
  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('[BusGo API Error]', err?.message || err);
    res.status(err?.status || 500).json({ error: 'An unexpected server error occurred.' });
  });

  const server = http.createServer(app);
  initWebSocketServer(server);

  server.listen(ENV.PORT, '0.0.0.0', () => {
    console.log(`[BusGo] Server running on http://localhost:${ENV.PORT} (${db.mode})`);
  });
}

bootstrap().catch((err) => {
  console.error('[BusGo] Fatal boot error:', err);
  process.exit(1);
});
