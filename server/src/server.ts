import { buildApp } from './app.js';
import { loadConfig } from './config/env.js';
import { createPgPool } from './db/pool.js';
import { createRedisClient } from './db/redis.js';

async function main() {
  const config = loadConfig();
  const pool = createPgPool();
  const redis = createRedisClient(config.redisUrl);

  const app = await buildApp({
    pool,
    redis,
    config,
    logger: true
  });

  const shutdown = async (signal: string) => {
    app.log.info({ signal }, 'Shutting down Fastify server...');
    await app.close().catch(() => {});
    await redis.quit().catch(() => {});
    await pool.end().catch(() => {});
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  await app.listen({ port: config.port, host: config.host });
  app.log.info(`LZHCard API listening on ${config.host}:${config.port}`);
}

main().catch((err) => {
  console.error('[Server] Fatal startup error:', err);
  process.exit(1);
});
