import Redis from 'ioredis';

const rawRedisUrl = process.env.REDIS_URL?.trim();

function parseValidRedisUrl(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    const isValidProtocol = parsed.protocol === 'redis:' || parsed.protocol === 'rediss:';
    if (!isValidProtocol || !parsed.hostname) {
      return null;
    }
    return raw;
  } catch {
    return null;
  }
}

const validatedRedisUrl = parseValidRedisUrl(rawRedisUrl);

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

export const redis: Redis | null = validatedRedisUrl ? createRedisClient(validatedRedisUrl) : null;

if (!rawRedisUrl) {
  console.warn('[redis] REDIS_URL is not set — caching is disabled.');
} else if (!validatedRedisUrl) {
  console.warn('[redis] REDIS_URL is invalid (expected redis:// or rediss:// URL) — caching is disabled.');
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

export function getRedisStatus(): 'connected' | 'disconnected' | 'unconfigured' | 'invalid' {
  if (!rawRedisUrl) return 'unconfigured';
  if (!redis) return 'invalid';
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
