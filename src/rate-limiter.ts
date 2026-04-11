/**
 * @omnifolio/rate-governor — Core Rate Limiter
 *
 * In-memory rate limiter with automatic cleanup and emergency eviction.
 * Works standalone for single-instance deployments; pair with a RedisAdapter
 * for multi-instance / Cloud Run / Kubernetes environments.
 *
 * Built by OmniFolio — https://omnifolio.app
 */

import type {
  RateLimitConfig,
  RateLimitResult,
  RateLimitRecord,
  RateLimitStats,
  RedisAdapter,
} from './types';

// ── In-memory store ──────────────────────────────────────────────

const store = new Map<string, RateLimitRecord>();
const MAX_STORE_SIZE = 10_000;

let cleanupTimer: ReturnType<typeof setInterval> | null = null;

function ensureCleanup() {
  if (cleanupTimer) return;
  cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, record] of store) {
      if (now > record.resetTime && (!record.blockUntil || now > record.blockUntil)) {
        store.delete(key);
      }
    }
    // Emergency eviction
    if (store.size > MAX_STORE_SIZE) {
      const entries = [...store.entries()].sort((a, b) => a[1].resetTime - b[1].resetTime);
      const toRemove = entries.slice(0, store.size - MAX_STORE_SIZE);
      for (const [key] of toRemove) store.delete(key);
    }
  }, 60_000);
  // Allow Node to exit even if the timer is still running
  if (cleanupTimer && typeof cleanupTimer === 'object' && 'unref' in cleanupTimer) {
    cleanupTimer.unref();
  }
}

// ── In-memory check ──────────────────────────────────────────────

/**
 * Check (and increment) rate limit using the in-memory store.
 *
 * This is the synchronous fast-path used for single-instance deployments
 * or as a fallback when Redis is unavailable.
 */
export function checkRateLimit(
  identifier: string,
  config: RateLimitConfig,
): RateLimitResult {
  ensureCleanup();

  const now = Date.now();
  let record = store.get(identifier);

  // Blocked?
  if (record?.blocked && record.blockUntil && now < record.blockUntil) {
    const retryAfter = Math.ceil((record.blockUntil - now) / 1000);
    return {
      success: false,
      remaining: 0,
      retryAfter,
      headers: buildHeaders(config.limit, 0, record.blockUntil, retryAfter),
    };
  }

  // New window
  if (!record || now > record.resetTime) {
    record = { count: 1, resetTime: now + config.windowMs, blocked: false };
    store.set(identifier, record);
    return {
      success: true,
      remaining: config.limit - 1,
      headers: buildHeaders(config.limit, config.limit - 1, record.resetTime),
    };
  }

  record.count++;

  // Over limit
  if (record.count > config.limit) {
    if (config.blockDuration) {
      record.blocked = true;
      record.blockUntil = now + config.blockDuration;
    }
    const retryAfter = Math.ceil((record.resetTime - now) / 1000);
    return {
      success: false,
      remaining: 0,
      retryAfter,
      headers: buildHeaders(config.limit, 0, record.resetTime, retryAfter),
    };
  }

  return {
    success: true,
    remaining: config.limit - record.count,
    headers: buildHeaders(config.limit, config.limit - record.count, record.resetTime),
  };
}

// ── Redis-backed check ───────────────────────────────────────────

/**
 * Check (and increment) rate limit using a RedisAdapter.
 *
 * Uses atomic INCR+EXPIRE for the hot path (1 round-trip).
 * Falls back to in-memory if the adapter call returns `null`.
 */
export async function checkRateLimitAsync(
  identifier: string,
  config: RateLimitConfig,
  redis: RedisAdapter,
): Promise<RateLimitResult> {
  const now = Date.now();
  const key = `rl:${identifier}`;
  const blockKey = `${key}:blocked`;
  const ttlSeconds = Math.ceil(config.windowMs / 1000);

  // Check block
  if (config.blockDuration) {
    const blocked = await redis.get<{ until: number }>(blockKey);
    if (blocked && now < blocked.until) {
      const retryAfter = Math.ceil((blocked.until - now) / 1000);
      return {
        success: false,
        remaining: 0,
        retryAfter,
        headers: buildHeaders(config.limit, 0, blocked.until, retryAfter),
      };
    }
  }

  // Atomic increment
  const count = await redis.incrWithExpire(key, ttlSeconds);

  if (count === null) {
    // Redis failed — graceful fallback
    return checkRateLimit(identifier, config);
  }

  if (count > config.limit) {
    if (config.blockDuration) {
      const blockTtl = Math.ceil(config.blockDuration / 1000);
      await redis.set(blockKey, { until: now + config.blockDuration }, blockTtl);
    }
    return {
      success: false,
      remaining: 0,
      retryAfter: ttlSeconds,
      headers: buildHeaders(config.limit, 0, now + config.windowMs, ttlSeconds),
    };
  }

  return {
    success: true,
    remaining: config.limit - count,
    headers: buildHeaders(config.limit, config.limit - count, now + config.windowMs),
  };
}

// ── Admin helpers ────────────────────────────────────────────────

/** Get stats about the in-memory store */
export function getStats(): RateLimitStats {
  let blockedClients = 0;
  for (const record of store.values()) {
    if (record.blocked) blockedClients++;
  }
  return { totalClients: store.size, blockedClients };
}

/** Manually block an identifier for `durationMs` (default 1 hour) */
export function blockIdentifier(identifier: string, durationMs = 3_600_000): void {
  store.set(identifier, {
    count: 999_999,
    resetTime: Date.now() + durationMs,
    blocked: true,
    blockUntil: Date.now() + durationMs,
  });
}

/** Unblock a previously blocked identifier */
export function unblockIdentifier(identifier: string): void {
  store.delete(identifier);
}

/** Clear all rate limit records (useful in tests) */
export function clearStore(): void {
  store.clear();
}

// ── Helpers ──────────────────────────────────────────────────────

function buildHeaders(
  limit: number,
  remaining: number,
  resetEpochMs: number,
  retryAfter?: number,
): Record<string, string> {
  const h: Record<string, string> = {
    'X-RateLimit-Limit': limit.toString(),
    'X-RateLimit-Remaining': remaining.toString(),
    'X-RateLimit-Reset': new Date(resetEpochMs).toISOString(),
  };
  if (retryAfter !== undefined) {
    h['Retry-After'] = retryAfter.toString();
  }
  return h;
}
