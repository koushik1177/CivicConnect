const { rateLimit } = require("express-rate-limit");

const isTestEnv = process.env.NODE_ENV === "test";

/**
 * Pluggable rate-limiter store factory.
 * Uses an in-memory store by default; if REDIS_URL is configured and a Redis client
 * module is available, delegates to a Redis-backed store.
 */
function createPluggableStore(prefix = "rl") {
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) return undefined;

  try {
    // Optional Redis integration when REDIS_URL is set
    const { createClient } = require("redis");
    const client = createClient({ url: redisUrl });
    client.on("error", (err) => {
      console.warn("Redis rate-limit store error:", err.message);
    });
    client.connect().catch(() => {});

    return {
      async increment(key) {
        const redisKey = `${prefix}:${key}`;
        const totalHits = await client.incr(redisKey);
        if (totalHits === 1) {
          await client.pExpire(redisKey, 15 * 60 * 1000);
        }
        const ttl = await client.pTTL(redisKey);
        return {
          totalHits,
          resetTime: new Date(Date.now() + Math.max(0, ttl)),
        };
      },
      async decrement(key) {
        await client.decr(`${prefix}:${key}`);
      },
      async resetKey(key) {
        await client.del(`${prefix}:${key}`);
      },
    };
  } catch {
    console.warn("REDIS_URL is set but 'redis' package is not installed; falling back to memory store.");
    return undefined;
  }
}

const createLimiter = (windowMs, max, message, prefix) =>
  rateLimit({
    windowMs,
    max: isTestEnv ? 10000 : max,
    standardHeaders: true,
    legacyHeaders: false,
    store: createPluggableStore(prefix),
    message: { success: false, message },
  });

const authLimiter = createLimiter(
  15 * 60 * 1000,
  25,
  "Too many authentication attempts. Please try again later.",
  "rl_auth"
);

const aiLimiter = createLimiter(
  15 * 60 * 1000,
  40,
  "Too many AI analysis requests. Please try again later.",
  "rl_ai"
);

const apiLimiter = createLimiter(
  15 * 60 * 1000,
  300,
  "Too many requests. Please slow down.",
  "rl_api"
);

module.exports = { authLimiter, aiLimiter, apiLimiter, createPluggableStore };
