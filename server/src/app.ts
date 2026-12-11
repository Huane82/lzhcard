import fs from 'node:fs';
import path from 'node:path';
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
import { registerLearningRoutes } from './routes/learning.js';
import { registerDictionaryRoutes } from './routes/dictionary.js';
import { registerV15Routes } from './routes/v15.js';
import { refreshMonthlyAiPhrases } from './ai/kohakuNotifications.js';
import { registerTtsRoutes } from './routes/tts.js';
import { registerTelemetryRoutes } from './routes/telemetry.js';
import { registerReferralRoutes } from './routes/referrals.js';
import { registerMultiplayerRoutes } from './routes/multiplayer.js';
import { publishDueScheduledAnnouncements, registerSocialRoutes } from './routes/social.js';
import { registerStoreRoutes } from './routes/store.js';
import { registerLibraryRoutes } from './routes/library.js';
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
      'X-LZH-Platform',
      'X-LZH-Device-Id',
      'X-LZH-Session-Mode',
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
  await registerLibraryRoutes(app, {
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
  await registerLearningRoutes(app, {
    pool,
    config,
    authMiddleware
  });
  await registerDictionaryRoutes(app, {
    pool,
    authMiddleware
  });
  await registerV15Routes(app, {
    pool,
    config,
    authMiddleware
  });
  await registerTtsRoutes(app);
  await registerTelemetryRoutes(app, {
    pool,
    authMiddleware
  });
  await registerReferralRoutes(app, {
    pool,
    config,
    authMiddleware
  });

  // Periodic scheduler for admin scheduled announcements (every 30s)
  const annSchedulerTimer = setInterval(() => {
    void publishDueScheduledAnnouncements(pool, hub).catch(() => {});
  }, 30_000);
  annSchedulerTimer.unref?.();

  // 每 6 小時自動檢查小狐每月 100 句台日節日 AI 通知輪替（換月即自動生成 100 句並刪除舊月動態句，永久 100 句永不刪除）
  const kohakuMonthlyTimer = setInterval(() => {
    void refreshMonthlyAiPhrases(pool, config, { force: false }).catch(() => {});
  }, 6 * 60 * 60 * 1000);
  kohakuMonthlyTimer.unref?.();
  app.addHook('onClose', async () => {
    clearInterval(annSchedulerTimer);
    clearInterval(kohakuMonthlyTimer);
  });

  // Serve static frontend (www/) when mounted at /app/www (read-only volume)
  const wwwRoot = path.resolve(process.env.WWW_ROOT || '/app/www');
  if (fs.existsSync(path.join(wwwRoot, 'index.html'))) {
    const MIME_TYPES: Record<string, string> = {
      '.html': 'text/html; charset=utf-8',
      '.js': 'application/javascript; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.json': 'application/json; charset=utf-8',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.gif': 'image/gif',
      '.svg': 'image/svg+xml',
      '.webp': 'image/webp',
      '.ico': 'image/x-icon',
      '.txt': 'text/plain; charset=utf-8',
      '.woff': 'font/woff',
      '.woff2': 'font/woff2'
    };

    const sendStaticFile = (relPath: string, reply: import('fastify').FastifyReply) => {
      const cleanRel = relPath.replace(/^\/+/, '') || 'index.html';
      const resolved = path.resolve(wwwRoot, cleanRel);
      if (resolved !== wwwRoot && !resolved.startsWith(wwwRoot + path.sep)) {
        return reply.code(403).send({ ok: false, error: 'Forbidden' });
      }
      if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
        return null;
      }
      const ext = path.extname(resolved).toLowerCase();
      const mime = MIME_TYPES[ext] || 'application/octet-stream';
      const cacheControl = ext === '.html' || cleanRel === 'sw.js' ? 'no-cache' : 'public, max-age=300';
      reply.header('Content-Type', mime);
      reply.header('Cache-Control', cacheControl);
      return reply.send(fs.createReadStream(resolved));
    };

    app.get('/', async (_req, reply) => {
      return sendStaticFile('index.html', reply) ?? reply.code(404).send({ ok: false, error: 'Not Found' });
    });

    app.setNotFoundHandler(async (req, reply) => {
      if (req.method === 'GET' || req.method === 'HEAD') {
        const rawPath = (req.url || '/').split('?')[0];
        let decodedPath = rawPath;
        try {
          decodedPath = decodeURIComponent(rawPath);
        } catch {
          return reply.code(400).send({ ok: false, error: 'Bad Request' });
        }
        const isApiPrefix =
          decodedPath.startsWith('/v1/') ||
          decodedPath.startsWith('/api/') ||
          decodedPath.startsWith('/admin/') ||
          decodedPath.startsWith('/ai/') ||
          decodedPath === '/ws';
        if (!isApiPrefix) {
          const served = sendStaticFile(decodedPath, reply);
          if (served) return served;
        }
      }
      return reply.code(404).send({
        message: `Route ${req.method}:${req.url} not found`,
        error: 'Not Found',
        statusCode: 404
      });
    });
  }

  return app;
}
