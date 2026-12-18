// Remembers URLs opened from the dashboard so that the resulting page load
// is not recorded as a new visit.
export class RecordingSuppressor {
  private readonly suppressedAt = new Map<string, number>();

  constructor(
    private readonly durationMs: number,
    private readonly now: () => number = Date.now
  ) {}

  suppress(url: string): void {
    this.prune();
    this.suppressedAt.set(url, this.now());
  }

  // Returns true (and consumes the entry) if the URL was suppressed recently
  isSuppressed(url: string): boolean {
    const time = this.suppressedAt.get(url);
    if (time === undefined) return false;
    this.suppressedAt.delete(url);
    return this.now() - time < this.durationMs;
  }

  get size(): number {
    return this.suppressedAt.size;
  }

  // Drop expired entries so the map does not grow forever
  private prune(): void {
    const now = this.now();
    for (const [url, time] of this.suppressedAt) {
      if (now - time >= this.durationMs) this.suppressedAt.delete(url);
    }
  }
}
