/**
 * @omnifolio/rate-governor — IP Extraction Helpers
 *
 * Extract the real client IP from common proxy / CDN headers.
 * Works behind Cloudflare, AWS ALB, GCP Cloud Run, nginx, etc.
 *
 * Built by OmniFolio — https://omnifolio.app
 */

/**
 * Extract the client IP from a standard `Headers` object.
 *
 * Checks (in order): `cf-connecting-ip`, `x-forwarded-for`, `x-real-ip`.
 * Returns `'unknown'` if no IP can be determined.
 *
 * ```ts
 * const ip = getClientIP(request.headers);
 * const result = checkRateLimit(`ip:${ip}`, Presets.STANDARD);
 * ```
 */
export function getClientIP(headers: { get(name: string): string | null }): string {
  // Cloudflare
  const cfIp = headers.get('cf-connecting-ip');
  if (cfIp) return cfIp;

  // Standard proxy header (first entry is the real client)
  const forwarded = headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();

  // nginx / other reverse proxies
  const realIp = headers.get('x-real-ip');
  if (realIp) return realIp;

  return 'unknown';
}

/**
 * Build a rate-limit identifier from a request.
 *
 * If a `userId` is provided, uses `user:{userId}`.
 * Otherwise falls back to `ip:{clientIP}`.
 */
export function buildIdentifier(
  headers: { get(name: string): string | null },
  userId?: string,
): string {
  if (userId) return `user:${userId}`;
  return `ip:${getClientIP(headers)}`;
}
