/**
 * Einfaches Rate-Limit (gleitendes Fenster) im Speicher des Server-Prozesses.
 * Reicht für eine private App; bei mehreren Instanzen müsste es in die Datenbank.
 */
export class RateLimiter {
  private hits = new Map<string, number[]>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
  ) {}

  /** true = erlaubt (und gezählt), false = Limit erreicht */
  take(key: string, now = Date.now()): boolean {
    const recent = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    if (recent.length >= this.limit) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(now);
    this.hits.set(key, recent);
    if (this.hits.size > 1000) this.prune(now);
    return true;
  }

  /** Sekunden bis wieder ein Aufruf erlaubt ist */
  retryAfter(key: string, now = Date.now()): number {
    const recent = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    if (recent.length < this.limit) return 0;
    return Math.ceil((this.windowMs - (now - recent[0])) / 1000);
  }

  private prune(now: number) {
    for (const [key, times] of this.hits) {
      if (times.every((t) => now - t >= this.windowMs)) this.hits.delete(key);
    }
  }
}
