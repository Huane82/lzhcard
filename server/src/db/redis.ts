import { Redis } from 'ioredis';

export type RedisClient = Redis;

export function createRedisClient(redisUrl: string): Redis {
  const client = new Redis(redisUrl, {
    maxRetriesPerRequest: 2,
    enableReadyCheck: true,
    lazyConnect: true,
    retryStrategy(times: number) {
      return Math.min(times * 200, 3000);
    }
  });

  client.on('error', (err: Error) => {
    console.warn('[Redis] Connection warning:', err.message);
  });

  return client;
}

export async function pingRedisSafe(client: Redis | null): Promise<boolean> {
  if (!client) return false;
  try {
    if (client.status === 'wait') {
      await client.connect();
    }
    const res = await client.ping();
    return res === 'PONG';
  } catch {
    return false;
  }
}
