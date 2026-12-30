import { createClient } from 'redis';
import { env } from '../config/env.js';

let redisClient = null;
let redisReady = false;
let redisInitAttempted = false;

const memoryStore = new Map();

// Periodic cleanup for in-memory store so it never leaks memory
const cleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of memoryStore.entries()) {
    if (entry.resetAt <= now) {
      memoryStore.delete(key);
    }
  }
}, 60_000);
cleanupTimer.unref?.();

export async function initRedis() {
  if (redisInitAttempted) return redisClient;
  redisInitAttempted = true;

  if (!env.redisUrl) {
    console.log('[Cache/RateLimit] REDIS_URL not set — using in-memory fallback');
    return null;
  }

  try {
    redisClient = createClient({
      url: env.redisUrl,
      socket: {
        connectTimeout: 5000,
        reconnectStrategy: (retries) => {
          if (retries > 3) return false;
          return Math.min(retries * 500, 2000);
        },
      },
    });

    redisClient.on('error', (err) => {
      redisReady = false;
      console.warn('[Redis] Error (falling back to in-memory):', err.message);
    });

    redisClient.on('ready', () => {
      redisReady = true;
      console.log('[Redis] Connected for rate limiting & caching');
    });

    await redisClient.connect();
    redisReady = true;
    return redisClient;
  } catch (err) {
    redisReady = false;
    console.warn('[Redis] Unavailable, using in-memory fallback:', err.message);
    return null;
  }
}

export async function closeRedis() {
  if (redisClient && redisClient.isOpen) {
    try {
      await redisClient.quit();
    } catch {
      // Ignore shutdown errors
    }
  }
}

export function getCacheBackend() {
  return redisReady ? 'redis' : 'memory';
}

export async function cacheGet(key) {
  if (redisReady && redisClient) {
    try {
      const val = await redisClient.get(key);
      return val ? JSON.parse(val) : null;
    } catch {
      // Fall through to memory
    }
  }
  const entry = memoryStore.get(`cache:${key}`);
  if (!entry || entry.resetAt <= Date.now()) {
    memoryStore.delete(`cache:${key}`);
    return null;
  }
  return entry.value;
}

export async function cacheSet(key, value, ttlSeconds = 120) {
  if (redisReady && redisClient) {
    try {
      await redisClient.set(key, JSON.stringify(value), { EX: ttlSeconds });
      return;
    } catch {
      // Fall through to memory
    }
  }
  memoryStore.set(`cache:${key}`, {
    value,
    resetAt: Date.now() + ttlSeconds * 1000,
  });
}

export function createRateLimiter({ windowMs = 60_000, max = 30, prefix = 'rl' } = {}) {
  const windowSeconds = Math.ceil(windowMs / 1000);

  return async function rateLimiter(req, res, next) {
    const clientIp =
      req.headers['x-forwarded-for']?.toString().split(',')[0].trim() ||
      req.socket?.remoteAddress ||
      'unknown';
    const key = `${prefix}:${clientIp}`;

    try {
      if (redisReady && redisClient) {
        const count = await redisClient.incr(key);
        if (count === 1) {
          await redisClient.expire(key, windowSeconds);
        }
        const ttl = await redisClient.ttl(key);
        res.setHeader('X-RateLimit-Limit', String(max));
        res.setHeader('X-RateLimit-Remaining', String(Math.max(0, max - count)));
        if (count > max) {
          res.setHeader('Retry-After', String(Math.max(1, ttl)));
          return res.status(429).json({
            error: 'Too many requests. Please slow down and try again shortly.',
          });
        }
        return next();
      }
    } catch {
      // Fall back to in-memory limiter silently
    }

    const now = Date.now();
    let entry = memoryStore.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
    }
    entry.count += 1;
    memoryStore.set(key, entry);

    const remaining = Math.max(0, max - entry.count);
    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));

    if (entry.count > max) {
      const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfter));
      return res.status(429).json({
        error: 'Too many requests. Please slow down and try again shortly.',
      });
    }

    next();
  };
}
