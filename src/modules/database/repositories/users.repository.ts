import { Injectable } from '@nestjs/common';

import { MysqlService } from '../mysql.service';
import { DbTime, UserRow } from '../rows.types';
import { escapeLike } from './analytics.repository';
import { BaseRepository, Param } from './base.repository';

/** 관리 화면 사용자 목록의 정렬. 모두 내림차순이고 id 로 끝난다(페이지가 흔들리지 않게). */
export const USER_SORTS = ['lastSeen', 'messages', 'firstSeen'] as const;
export type UserSort = (typeof USER_SORTS)[number];

const ORDER_BY: Record<UserSort, string> = {
  lastSeen: 'last_seen_at DESC, id',
  messages: 'message_count DESC, last_seen_at DESC, id',
  firstSeen: 'first_seen_at DESC, id',
};

export interface AdminUserFilter {
  /** 카카오 키의 **앞부분**(화면에 보이는 6글자) 또는 users.id 그대로. */
  q?: string;
  sort: UserSort;
}

/** 사용자 한 명의 활동 요약. 관리 화면 상세. */
export interface AdminUserDetail {
  user: UserRow;
  domains: { domain: string; n: number }[];
  recommendations: number;
  clicks: number;
  lastUtterance: { utterance: string; created_at: DbTime } | null;
}

/**
 * 메모리 캐시 상한. 발화자 한 명당 한 칸이라 넉넉해도 가볍다.
 * (intent.service 와 같은 방식 — Map 은 삽입 순서를 지키므로 가장 오래된 것부터 버린다.)
 */
const MAX_ENTRIES = 5000;

@Injectable()
export class UsersRepository extends BaseRepository {
  protected readonly tableName = 'users';

  /**
   * `kakao_user_key` → 사용자 행.
   *
   * **같은 사람이 계속 말을 건다.** 단톡방에서 한 번 등록된 뒤로는 그 사람의 행이
   * 바뀔 일이 없는데, 예전에는 발화마다 users 를 조회했다. 그 왕복이 카카오 3.5초
   * 예산 안에 있었고, 더 중요하게는 **DB 처리량을 한 칸씩 먹었다** —
   * 요청당 왕복 7회 중 1회가 이것이다 ([LOADTEST.md](../../../../docs/LOADTEST.md)).
   */
  private readonly cache = new Map<string, UserRow>();

  constructor(db: MysqlService) {
    super(db);
  }

  /** 카카오 botUserKey 로 사용자 upsert 후 행을 돌려준다. */
  async getOrCreate(kakaoUserKey: string): Promise<UserRow | null> {
    const hit = this.cache.get(kakaoUserKey);
    if (hit) return hit;

    const existing = await this.find(kakaoUserKey);
    if (existing) return this.remember(kakaoUserKey, existing);

    // 두 요청이 같은 사람을 동시에 등록할 수 있다 — 중복이면 먼저 들어간 행을 쓴다.
    const { sql, params } = this.insertSql(
      [{ id: crypto.randomUUID(), kakao_user_key: kakaoUserKey }],
      'ignore',
    );
    const inserted = await this.execute(sql, params, 'insert user');
    const created = inserted ? await this.find(kakaoUserKey) : null;
    // ⚠️ **실패(null)는 캐시하지 않는다.** DB 가 1초 흔들린 것을 캐시에 굳히면
    //    그 사람은 프로세스가 사는 동안 영영 userId 없이 돈다 — 기록이 통째로 빈다.
    return created ? this.remember(kakaoUserKey, created) : null;
  }

  private find(kakaoUserKey: string): Promise<UserRow | null> {
    return this.selectOne<UserRow>(
      'SELECT * FROM users WHERE kakao_user_key = ? LIMIT 1',
      [kakaoUserKey],
      'select user',
    );
  }

  // ------------------------------------------------------------ 관리 화면
  /** 사용자 목록 한 페이지 + 전체 수. 키는 그대로 돌려준다 — 가리는 건 컨트롤러 몫이다. */
  async adminList(
    filter: AdminUserFilter,
    slice: { limit: number; offset: number },
  ): Promise<{ total: number; rows: UserRow[] } | null> {
    const where: string[] = [];
    const params: Param[] = [];
    if (filter.q) {
      // 앞부분 일치라 유일 인덱스를 탄다. 키는 대소문자를 가린다(utf8mb4_0900_bin).
      where.push('(kakao_user_key LIKE ? OR id = ?)');
      params.push(`${escapeLike(filter.q)}%`, filter.q);
    }
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const [total, rows] = await Promise.all([
      this.selectOne<{ n: number }>(`SELECT COUNT(*) AS n FROM users ${clause}`, params, 'admin users count'),
      this.select<UserRow>(
        `SELECT id, kakao_user_key, first_seen_at, last_seen_at, message_count
           FROM users ${clause}
          ORDER BY ${ORDER_BY[filter.sort]}
          LIMIT ? OFFSET ?`,
        [...params, slice.limit, slice.offset],
        'admin users',
      ),
    ]);
    if (!total || !rows) return null;
    return { total: total.n, rows };
  }

  /** 한 사람의 활동 요약. 없으면 undefined, DB 실패면 null. */
  async adminFind(id: string): Promise<AdminUserDetail | undefined | null> {
    const users = await this.select<UserRow>(
      'SELECT id, kakao_user_key, first_seen_at, last_seen_at, message_count FROM users WHERE id = ?',
      [id],
      'admin user',
    );
    if (users === null) return null;
    const user = users[0];
    if (!user) return undefined;

    const [domains, recs, last] = await Promise.all([
      this.select<{ domain: string; n: number }>(
        'SELECT domain, COUNT(*) AS n FROM messages WHERE user_id = ? GROUP BY domain ORDER BY n DESC, domain',
        [id],
        'admin user domains',
      ),
      this.selectOne<{ recommendations: number; clicks: number | null }>(
        `SELECT COUNT(DISTINCT r.id) AS recommendations, COALESCE(SUM(i.click_count), 0) AS clicks
           FROM recommendations r
           LEFT JOIN recommendation_items i ON i.recommendation_id = r.id
          WHERE r.user_id = ?`,
        [id],
        'admin user recommendations',
      ),
      this.select<{ utterance: string; created_at: DbTime }>(
        'SELECT utterance, created_at FROM messages WHERE user_id = ? ORDER BY created_at DESC, id LIMIT 1',
        [id],
        'admin user last utterance',
      ),
    ]);
    if (!domains || !recs || !last) return null;
    return {
      user,
      domains,
      recommendations: Number(recs.recommendations),
      clicks: Number(recs.clicks ?? 0),
      lastUtterance: last[0] ?? null,
    };
  }

  /** 테스트·운영 점검용. */
  clearMemory(): void {
    this.cache.clear();
  }

  private remember(key: string, row: UserRow): UserRow {
    if (this.cache.size >= MAX_ENTRIES) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    this.cache.set(key, row);
    return row;
  }
}
