/** Messages one user may send through the socket within SEND_WINDOW_MS. */
export const SEND_LIMIT = 20;
export const SEND_WINDOW_MS = 10_000;

/**
 * Sliding-window limit for `message:send`. The HTTP rate limiter doesn't see socket events, so
 * without this one client could flood a chat. Counted per user, not per socket: several open
 * tabs share one limit. Kept in memory — enough for one API instance.
 */
export class SlidingWindowLimit {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly limit = SEND_LIMIT,
    private readonly windowMs = SEND_WINDOW_MS,
  ) {}

  /** Records an attempt and says whether it is allowed. A refused attempt doesn't count. */
  allow(key: string, now = Date.now()): boolean {
    const recent = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    if (recent.length >= this.limit) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(now);
    this.hits.set(key, recent);
    return true;
  }
}
