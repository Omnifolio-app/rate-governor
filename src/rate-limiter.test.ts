import { describe, it, expect, beforeEach } from 'vitest';
import {
  checkRateLimit,
  getStats,
  blockIdentifier,
  unblockIdentifier,
  clearStore,
} from './rate-limiter';
import type { RateLimitConfig } from './types';

const STANDARD: RateLimitConfig = {
  limit: 5,
  windowMs: 60_000,
  message: 'Too many requests',
};

const WITH_BLOCK: RateLimitConfig = {
  limit: 3,
  windowMs: 60_000,
  blockDuration: 30_000,
  message: 'Blocked',
};

describe('checkRateLimit', () => {
  beforeEach(() => {
    clearStore();
  });

  it('allows requests within the limit', () => {
    for (let i = 0; i < 5; i++) {
      const result = checkRateLimit('user:1', STANDARD);
      expect(result.success).toBe(true);
    }
  });

  it('returns correct remaining count', () => {
    const r1 = checkRateLimit('user:2', STANDARD);
    expect(r1.remaining).toBe(4);

    const r2 = checkRateLimit('user:2', STANDARD);
    expect(r2.remaining).toBe(3);
  });

  it('rejects when over limit', () => {
    for (let i = 0; i < 5; i++) {
      checkRateLimit('user:3', STANDARD);
    }
    const result = checkRateLimit('user:3', STANDARD);
    expect(result.success).toBe(false);
    expect(result.remaining).toBe(0);
    expect(result.retryAfter).toBeGreaterThan(0);
  });

  it('returns standard rate limit headers', () => {
    const result = checkRateLimit('user:4', STANDARD);
    expect(result.headers).toHaveProperty('X-RateLimit-Limit', '5');
    expect(result.headers).toHaveProperty('X-RateLimit-Remaining');
    expect(result.headers).toHaveProperty('X-RateLimit-Reset');
  });

  it('sets Retry-After header when rate limited', () => {
    for (let i = 0; i <= 5; i++) {
      checkRateLimit('user:5', STANDARD);
    }
    const result = checkRateLimit('user:5', STANDARD);
    expect(result.headers).toHaveProperty('Retry-After');
  });

  it('blocks identifier when blockDuration is set', () => {
    for (let i = 0; i <= 3; i++) {
      checkRateLimit('user:6', WITH_BLOCK);
    }
    // Should now be blocked
    const result = checkRateLimit('user:6', WITH_BLOCK);
    expect(result.success).toBe(false);
    expect(result.remaining).toBe(0);
  });

  it('different identifiers are tracked independently', () => {
    for (let i = 0; i < 5; i++) {
      checkRateLimit('user:a', STANDARD);
    }
    const resultA = checkRateLimit('user:a', STANDARD);
    expect(resultA.success).toBe(false);

    const resultB = checkRateLimit('user:b', STANDARD);
    expect(resultB.success).toBe(true);
    expect(resultB.remaining).toBe(4);
  });
});

describe('blockIdentifier / unblockIdentifier', () => {
  beforeEach(() => {
    clearStore();
  });

  it('manually blocks an identifier', () => {
    blockIdentifier('bad-actor');
    const result = checkRateLimit('bad-actor', STANDARD);
    expect(result.success).toBe(false);
    expect(result.remaining).toBe(0);
  });

  it('unblockIdentifier allows requests again', () => {
    blockIdentifier('rehabilitated');
    unblockIdentifier('rehabilitated');
    const result = checkRateLimit('rehabilitated', STANDARD);
    expect(result.success).toBe(true);
  });
});

describe('getStats', () => {
  beforeEach(() => {
    clearStore();
  });

  it('reports zero when store is empty', () => {
    const stats = getStats();
    expect(stats.totalClients).toBe(0);
    expect(stats.blockedClients).toBe(0);
  });

  it('counts clients and blocked clients', () => {
    checkRateLimit('c1', STANDARD);
    checkRateLimit('c2', STANDARD);
    blockIdentifier('c3');

    const stats = getStats();
    expect(stats.totalClients).toBe(3);
    expect(stats.blockedClients).toBe(1);
  });
});

describe('clearStore', () => {
  it('removes all records', () => {
    checkRateLimit('x', STANDARD);
    checkRateLimit('y', STANDARD);
    clearStore();
    expect(getStats().totalClients).toBe(0);
  });
});
