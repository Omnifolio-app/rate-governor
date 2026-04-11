/**
 * @omnifolio/rate-governor
 *
 * Production-grade rate limiter with in-memory + Redis support,
 * subscription tiers, automatic cleanup, and request deduplication.
 *
 * Built by OmniFolio — https://omnifolio.app
 */

// Core
export {
  checkRateLimit,
  checkRateLimitAsync,
  getStats,
  blockIdentifier,
  unblockIdentifier,
  clearStore,
} from './rate-limiter';

// Presets & subscription helpers
export {
  Presets,
  getSubscriptionMultiplier,
  getSubscriptionRateLimit,
} from './presets';

// IP / identifier helpers
export { getClientIP, buildIdentifier } from './helpers';

// Types
export type {
  RateLimitConfig,
  RateLimitResult,
  RateLimitRecord,
  RateLimitStats,
  RedisAdapter,
} from './types';
