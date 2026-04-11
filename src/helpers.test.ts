import { describe, it, expect } from 'vitest';
import { getClientIP, buildIdentifier } from './helpers';

// ── Mock headers helper ──────────────────────────────────────────

function makeHeaders(map: Record<string, string>): { get(name: string): string | null } {
  return {
    get(name: string) {
      return map[name.toLowerCase()] ?? null;
    },
  };
}

describe('getClientIP', () => {
  it('extracts from cf-connecting-ip (Cloudflare)', () => {
    const headers = makeHeaders({ 'cf-connecting-ip': '1.2.3.4' });
    expect(getClientIP(headers)).toBe('1.2.3.4');
  });

  it('extracts first IP from x-forwarded-for', () => {
    const headers = makeHeaders({ 'x-forwarded-for': '10.0.0.1, 192.168.1.1, 172.16.0.1' });
    expect(getClientIP(headers)).toBe('10.0.0.1');
  });

  it('trims whitespace from x-forwarded-for', () => {
    const headers = makeHeaders({ 'x-forwarded-for': '  10.0.0.1 , 192.168.1.1' });
    expect(getClientIP(headers)).toBe('10.0.0.1');
  });

  it('extracts from x-real-ip', () => {
    const headers = makeHeaders({ 'x-real-ip': '172.16.0.5' });
    expect(getClientIP(headers)).toBe('172.16.0.5');
  });

  it('prefers cf-connecting-ip over x-forwarded-for', () => {
    const headers = makeHeaders({
      'cf-connecting-ip': '1.1.1.1',
      'x-forwarded-for': '2.2.2.2',
    });
    expect(getClientIP(headers)).toBe('1.1.1.1');
  });

  it('returns "unknown" when no IP headers present', () => {
    const headers = makeHeaders({});
    expect(getClientIP(headers)).toBe('unknown');
  });
});

describe('buildIdentifier', () => {
  it('uses userId when provided', () => {
    const headers = makeHeaders({ 'cf-connecting-ip': '1.1.1.1' });
    expect(buildIdentifier(headers, 'user-123')).toBe('user:user-123');
  });

  it('falls back to IP when no userId', () => {
    const headers = makeHeaders({ 'cf-connecting-ip': '5.5.5.5' });
    expect(buildIdentifier(headers)).toBe('ip:5.5.5.5');
  });

  it('uses "unknown" IP when no headers and no userId', () => {
    const headers = makeHeaders({});
    expect(buildIdentifier(headers)).toBe('ip:unknown');
  });
});
