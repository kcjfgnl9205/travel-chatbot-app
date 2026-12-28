/**
 * 짧은 시간에 너무 많이 시도하면 막는다. **프로세스 메모리에만 둔다.**
 *
 * 로그인 실패를 막지 않으면 비밀번호를 끝없이 대입해볼 수 있고, 가입을 막지 않으면
 * 스크립트 하나로 계정 테이블을 채울 수 있다. 관리 화면 쓰는 사람은 몇 명이라 넉넉한
 * 한도로도 사람은 걸리지 않는다.
 *
 * ⚠️ 재시작하면 잊는다. 컨테이너가 하나라(docker compose 의 app) 지금은 이걸로 충분하다.
 */
export class AttemptLimiter {
  private readonly hits = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly max: number,
    private readonly windowMs: number,
    /** 키가 이만큼 쌓이면 만료된 것부터 치운다. 메모리가 끝없이 늘지 않게. */
    private readonly maxKeys = 10_000,
  ) {}

  /** 막혔으면 다시 시도할 수 있을 때까지 남은 초, 아니면 0. */
  blockedFor(key: string, now = Date.now()): number {
    const entry = this.hits.get(key);
    if (!entry || entry.resetAt <= now) return 0;
    return entry.count >= this.max ? Math.ceil((entry.resetAt - now) / 1000) : 0;
  }

  hit(key: string, now = Date.now()): void {
    const entry = this.hits.get(key);
    if (!entry || entry.resetAt <= now) {
      if (this.hits.size >= this.maxKeys) this.prune(now);
      this.hits.set(key, { count: 1, resetAt: now + this.windowMs });
      return;
    }
    entry.count += 1;
  }

  clear(key: string): void {
    this.hits.delete(key);
  }

  private prune(now: number): void {
    for (const [key, entry] of this.hits) if (entry.resetAt <= now) this.hits.delete(key);
    // 전부 살아 있으면 가장 오래된 것부터 버린다 (Map 은 삽입 순서를 지킨다).
    while (this.hits.size >= this.maxKeys) {
      const oldest = this.hits.keys().next().value;
      if (oldest === undefined) break;
      this.hits.delete(oldest);
    }
  }
}
