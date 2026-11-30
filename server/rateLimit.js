'use strict';

/*
 * In-memory fixed-window IP rate limiter with automatic stale-entry cleanup.
 * Protects auth and chat APIs against brute-force and burst abuse.
 */

function createRateLimiter({ windowMs, max }) {
  const buckets = new Map();

  function prune(now) {
    for (const [key, bucket] of buckets.entries()) {
      if (now >= bucket.resetAt) {
        buckets.delete(key);
      }
    }
  }

  function check(clientKey) {
    const now = Date.now();
    if (buckets.size > 500) {
      prune(now);
    }

    let bucket = buckets.get(clientKey);
    if (!bucket || now >= bucket.resetAt) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(clientKey, bucket);
    }

    bucket.count += 1;
    const remaining = Math.max(0, max - bucket.count);
    const resetSeconds = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));

    return {
      allowed: bucket.count <= max,
      limit: max,
      remaining,
      resetSeconds
    };
  }

  return { check };
}

function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

module.exports = {
  createRateLimiter,
  getClientIp
};
