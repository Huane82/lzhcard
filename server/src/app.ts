import { Readable } from 'node:stream';
import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import websocket from '@fastify/websocket';
import type pg from 'pg';
import type { ServerConfig } from './config/env.js';
import { SessionGuardStore } from './auth/sessionGuard.js';
import { pingRedisSafe, type RedisClient } from './db/redis.js';
import { createAuthenticateMiddleware } from './middleware/authenticate.js';
import { RealtimeHub, registerRealtimeRoutes } from './realtime/wsHub.js';
import { registerAdminRoutes } from './routes/admin.js';
import { registerAiRoutes } from './routes/ai.js';
import { registerAuthRoutes } from './routes/auth.js';
import { registerBillingRoutes } from './routes/billing.js';
import { registerMultiplayerRoutes } from './routes/multiplayer.js';
import { registerSocialRoutes } from './routes/social.js';
import { registerStoreRoutes } from './routes/store.js';
import { registerSyncRoutes } from './routes/sync.js';

export interface BuildAppDeps {
  pool: pg.Pool;
  redis: RedisClient | null;
  config: ServerConfig;
  logger?: boolean;
}

export async function buildApp(deps: BuildAppDeps) {
  const { pool, redis, config } = deps;

  const app = Fastify({
    logger: deps.logger ?? false,
    trustProxy: true,
    bodyLimit: 20 * 1024 * 1024
  });

  const allowedOrigins = new Set(config.allowedCorsOrigins);
  const isOriginAllowed = (origin: string, hostHeader?: string | string[]) => {
    if (allowedOrigins.has(origin)) return true;
    const forwardedHost = Array.isArray(hostHeader) ? hostHeader[0] : hostHeader;
    if (forwardedHost) {
      try {
        const parsed = new URL(origin);
        if (parsed.host === forwardedHost) return true;
      } catch {
        return false;
      }
    }
    return false;
  };

  await app.register(cors, {
    origin: (origin, cb) => {
      // Allow non-browser / mobile native / curl / Worker requests without Origin header
      if (!origin) {
        cb(null, true);
        return;
      }
      if (allowedOrigins.has(origin)) {
        cb(null, true);
        return;
      }
      cb(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-AI-Feature',
      'X-Client-Platform',
      'X-Class-Group-Id',
      'X-Lzh-Worker-Timestamp',
      'X-Lzh-Worker-Signature',
      'X-Requested-With'
    ]
  });

  app.addHook('onRequest', async (req, reply) => {
    const method = req.method.toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return;
    const origin = req.headers.origin;
    if (!origin) return;
    const targetHost = req.headers['x-forwarded-host'] || req.headers.host;
    if (!isOriginAllowed(origin, targetHost)) {
      return reply.code(403).send({ ok: false, code: 'ORIGIN_NOT_ALLOWED', error: '不允許的來源網域' });
    }
  });

  await app.register(cookie, {
    secret: config.cookieSecret
  });

  await app.register(multipart, {
    limits: {
      fileSize: 16 * 1024 * 1024,
      files: 2
    }
  });

  await app.register(rateLimit, {
    global: true,
    max: 300,
    timeWindow: '1 minute'
  });

  await app.register(websocket, {
    options: { maxPayload: 1024 * 1024 }
  });

  const sessionGuard = new SessionGuardStore(redis);
  const authMiddleware = createAuthenticateMiddleware({
    pool,
    config,
    sessionGuard
  });
  const hub = new RealtimeHub(pool, redis);
  await hub.init();
  app.addHook('onClose', async () => {
    await hub.close();
  });

  app.get('/healthz', async () => ({
    ok: true,
    service: 'lzhcard-api',
    timestamp: Date.now()
  }));

  app.get('/readyz', async (_req, reply) => {
    let pgOk = false;
    try {
      await pool.query('SELECT 1');
      pgOk = true;
    } catch {
      pgOk = false;
    }
    const redisOk = await pingRedisSafe(redis);
    if (!pgOk) {
      return reply.code(503).send({ ok: false, pg: false, redis: redisOk });
    }
    return reply.send({ ok: true, pg: pgOk, redis: redisOk });
  });

  await app.register(async (billingApp) => {
    billingApp.addHook('preParsing', async (req, _reply, payload) => {
      if (!req.url.split('?')[0].startsWith('/v1/billing/webhooks/')) {
        return payload;
      }
      const chunks: Buffer[] = [];
      for await (const chunk of payload) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      const rawBuf = Buffer.concat(chunks);
      req.rawBody = rawBuf;
      return Readable.from(rawBuf);
    });

    await registerBillingRoutes(billingApp, {
      pool,
      config,
      authMiddleware
    });
  });

  await registerAuthRoutes(app, {
    pool,
    config,
    sessionGuard,
    authMiddleware
  });
  await registerSyncRoutes(app, {
    pool,
    authMiddleware
  });
  await registerAiRoutes(app, {
    pool,
    config,
    authMiddleware
  });
  await registerStoreRoutes(app, {
    pool,
    authMiddleware
  });
  await registerAdminRoutes(app, {
    pool,
    config,
    authMiddleware
  });
  await registerRealtimeRoutes(app, {
    hub,
    authMiddleware
  });
  await registerSocialRoutes(app, {
    pool,
    hub,
    authMiddleware
  });
  await registerMultiplayerRoutes(app, {
    pool,
    redis,
    hub,
    authMiddleware
  });

  return app;
}
