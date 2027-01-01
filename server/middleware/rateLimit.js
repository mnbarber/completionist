// Bounded in-memory fixed-window rate limiter, primarily to protect public upstream-API
// proxy routes (TMDB, RAWG, Google Books, AniList) from scraping bursts.
export function rateLimit({ windowMs = 60_000, max = 60, maxBuckets = 5000 } = {}) {
  const buckets = new Map();

  return (req, res, next) => {
    const now = Date.now();
    const key = req.uid || req.ip || 'unknown';

    let bucket = buckets.get(key);
    if (!bucket || now >= bucket.resetAt) {
      if (buckets.size >= maxBuckets) {
        for (const [k, b] of buckets) {
          if (now >= b.resetAt) buckets.delete(k);
        }
        while (buckets.size >= maxBuckets) {
          buckets.delete(buckets.keys().next().value);
        }
      }
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }

    bucket.count++;
    const remaining = Math.max(0, max - bucket.count);
    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));

    if (bucket.count > max) {
      const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfter));
      return res.status(429).json({ error: 'Too many requests. Please slow down and try again shortly.' });
    }

    next();
  };
}
