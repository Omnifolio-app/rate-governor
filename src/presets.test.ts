import { describe, it, expect } from 'vitest';
import {
  Presets,
  getSubscriptionMultiplier,
  getSubscriptionRateLimit,
} from './presets';

describe('Presets', () => {
  it('has all expected preset keys', () => {
    const expected = [
      'STANDARD', 'GENEROUS', 'API_DATA', 'AI', 'STRICT',
      'AUTH', 'WEBHOOK', 'PUBLIC_HOURLY', 'PUBLIC_READ',
    ];
    for (const key of expected) {
      expect(Presets).toHaveProperty(key);
    }
  });

  it('every preset has limit and windowMs', () => {
    for (const [name, config] of Object.entries(Presets)) {
      expect(config.limit).toBeGreaterThan(0);
      expect(config.windowMs).toBeGreaterThan(0);
    }
  });

  it('STANDARD is 60 req/min', () => {
    expect(Presets.STANDARD.limit).toBe(60);
    expect(Presets.STANDARD.windowMs).toBe(60_000);
  });

  it('AUTH is 5 req/15 min with 30 min block', () => {
    expect(Presets.AUTH.limit).toBe(5);
    expect(Presets.AUTH.windowMs).toBe(900_000);
    expect(Presets.AUTH.blockDuration).toBe(1_800_000);
  });

  it('every preset has a message', () => {
    for (const config of Object.values(Presets)) {
      expect(config.message).toBeTruthy();
    }
  });
});

describe('getSubscriptionMultiplier', () => {
  it('returns 10 for enterprise/whale', () => {
    expect(getSubscriptionMultiplier('enterprise')).toBe(10);
    expect(getSubscriptionMultiplier('WHALE')).toBe(10);
  });

  it('returns 5 for pro/investor', () => {
    expect(getSubscriptionMultiplier('pro')).toBe(5);
    expect(getSubscriptionMultiplier('Investor')).toBe(5);
  });

  it('returns 2 for plus/trader', () => {
    expect(getSubscriptionMultiplier('plus')).toBe(2);
    expect(getSubscriptionMultiplier('TRADER')).toBe(2);
  });

  it('returns 1 for free/unknown plans', () => {
    expect(getSubscriptionMultiplier('free')).toBe(1);
    expect(getSubscriptionMultiplier('unknown')).toBe(1);
    expect(getSubscriptionMultiplier('')).toBe(1);
  });

  it('is case-insensitive', () => {
    expect(getSubscriptionMultiplier('PRO')).toBe(getSubscriptionMultiplier('pro'));
    expect(getSubscriptionMultiplier('Enterprise')).toBe(getSubscriptionMultiplier('enterprise'));
  });
});

describe('getSubscriptionRateLimit', () => {
  it('scales limit by multiplier', () => {
    const config = getSubscriptionRateLimit(Presets.API_DATA, 'pro');
    expect(config.limit).toBe(500); // 100 × 5
    expect(config.windowMs).toBe(Presets.API_DATA.windowMs);
  });

  it('preserves other config fields', () => {
    const config = getSubscriptionRateLimit(Presets.AI, 'enterprise');
    expect(config.limit).toBe(300); // 30 × 10
    expect(config.blockDuration).toBe(Presets.AI.blockDuration);
    expect(config.message).toBe(Presets.AI.message);
  });

  it('returns unmodified config for free tier', () => {
    const config = getSubscriptionRateLimit(Presets.STANDARD, 'free');
    expect(config.limit).toBe(60);
  });
});
