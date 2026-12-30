/** Small in-memory limiter for public POST routes: at most `max` calls per visitor address per window. */
export function rateLimiter(max: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  return (request: Request) => {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "local";
    const now = Date.now();
    const recent = (hits.get(ip) ?? []).filter((t) => now - t < windowMs);
    recent.push(now);
    if (hits.size > 5000) hits.clear();
    hits.set(ip, recent);
    return recent.length > max;
  };
}
