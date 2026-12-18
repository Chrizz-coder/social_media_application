import Redis from 'ioredis';

const redisUrl = process.env.REDIS_URL?.trim();

function createRedisClient(url: string): Redis {
  const client = new Redis(url, {
    lazyConnect: true,
    connectTimeout: 2500,
    commandTimeout: 2000,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    retryStrategy(times) {
      if (times > 3) return null;
      return Math.min(times * 500, 2000);
    },
  });

  client.on('connect', () => {
    console.log('[redis] Connected');
  });

  client.on('error', (err) => {
    console.warn('[redis] Connection error:', err.message);
  });

  return client;
}

export const redis: Redis | null = redisUrl ? createRedisClient(redisUrl) : null;

if (!redis) {
  console.warn('[redis] REDIS_URL is not set — caching is disabled.');
}

async function ensureConnected(): Promise<Redis | null> {
  if (!redis) return null;
  if (redis.status === 'ready') return redis;
  if (redis.status === 'wait') {
    try {
      await redis.connect();
      return redis;
    } catch {
      return null;
    }
  }
  return null;
}

export async function safeRedisGet(key: string): Promise<string | null> {
  try {
    const client = await ensureConnected();
    if (!client) return null;
    return await client.get(key);
  } catch {
    return null;
  }
}

export async function safeRedisSet(
  key: string,
  value: string,
  ttlSeconds: number
): Promise<void> {
  try {
    const client = await ensureConnected();
    if (!client) return;
    await client.set(key, value, 'EX', ttlSeconds);
  } catch {
    // Non-fatal cache write failure
  }
}

export async function safeRedisDel(key: string): Promise<void> {
  try {
    const client = await ensureConnected();
    if (!client) return;
    await client.del(key);
  } catch {
    // Non-fatal cache invalidation failure
  }
}

export function getRedisStatus(): 'connected' | 'disconnected' | 'unconfigured' {
  if (!redis) return 'unconfigured';
  return redis.status === 'ready' ? 'connected' : 'disconnected';
}

export async function closeRedis(): Promise<void> {
  if (!redis) return;
  try {
    await redis.quit();
  } catch {
    redis.disconnect();
  }
}
