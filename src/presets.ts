/**
 * @omnifolio/rate-governor — Presets & Subscription Tiers
 *
 * Ready-to-use rate limit configurations for common use cases,
 * plus helpers to scale limits based on subscription plans.
 *
 * Built by OmniFolio — https://omnifolio.app
 */

import type { RateLimitConfig } from './types';

/**
 * Battle-tested rate limit presets.
 *
 * Each preset is a `RateLimitConfig` you can pass directly to
 * `checkRateLimit()` or `checkRateLimitAsync()`.
 */
export const Presets: Record<string, RateLimitConfig> = {
  /** 60 req/min — general API endpoints */
  STANDARD: {
    limit: 60,
    windowMs: 60_000,
    blockDuration: 60_000,
    message: 'Rate limit exceeded. Please slow down your requests.',
  },

  /** 120 req/min — read-heavy public endpoints */
  GENEROUS: {
    limit: 120,
    windowMs: 60_000,
    message: 'Rate limit exceeded. Please slow down your requests.',
  },

  /** 100 req/min — authenticated API data endpoints */
  API_DATA: {
    limit: 100,
    windowMs: 60_000,
    blockDuration: 60_000,
    message: 'API rate limit exceeded. Please slow down your requests.',
  },

  /** 30 req/min — expensive AI / LLM operations */
  AI: {
    limit: 30,
    windowMs: 60_000,
    blockDuration: 120_000,
    message: 'AI service rate limit exceeded. Please wait before making more AI requests.',
  },

  /** 10 req/min — highly sensitive operations */
  STRICT: {
    limit: 10,
    windowMs: 60_000,
    blockDuration: 300_000,
    message: 'Rate limit exceeded. You have been temporarily blocked.',
  },

  /** 5 req/15 min — authentication endpoints (login, register, password reset) */
  AUTH: {
    limit: 5,
    windowMs: 900_000,
    blockDuration: 1_800_000,
    message: 'Too many authentication attempts. Please wait 30 minutes.',
  },

  /** 1000 req/min — trusted webhook sources */
  WEBHOOK: {
    limit: 1000,
    windowMs: 60_000,
    message: 'Webhook rate limit exceeded.',
  },

  /** 1000 req/hour — public API consumers */
  PUBLIC_HOURLY: {
    limit: 1000,
    windowMs: 3_600_000,
    message: 'Rate limit exceeded. Please try again later.',
  },

  /** 200 req/min — public read endpoints */
  PUBLIC_READ: {
    limit: 200,
    windowMs: 60_000,
    message: 'Rate limit exceeded. Please try again later.',
  },
};

// ── Subscription tier helpers ────────────────────────────────────

/**
 * Get a multiplier for a subscription plan name.
 *
 * You can extend this mapping to match your own plan names.
 * The multiplier is applied to the `limit` field of any preset.
 */
export function getSubscriptionMultiplier(plan: string): number {
  const normalized = plan.toUpperCase();
  switch (normalized) {
    case 'ENTERPRISE':
    case 'WHALE':
      return 10;
    case 'PRO':
    case 'INVESTOR':
      return 5;
    case 'PLUS':
    case 'TRADER':
      return 2;
    default:
      return 1;
  }
}

/**
 * Scale a rate limit config by the subscription multiplier.
 *
 * ```ts
 * const config = getSubscriptionRateLimit(Presets.API_DATA, 'pro');
 * // config.limit === 500 (100 × 5)
 * ```
 */
export function getSubscriptionRateLimit(
  baseConfig: RateLimitConfig,
  plan: string,
): RateLimitConfig {
  const multiplier = getSubscriptionMultiplier(plan);
  return {
    ...baseConfig,
    limit: baseConfig.limit * multiplier,
  };
}
