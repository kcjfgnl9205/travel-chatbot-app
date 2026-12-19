import { Injectable } from '@nestjs/common';

import { MysqlService } from '../mysql.service';
import { DbTime } from '../rows.types';
import { BaseRepository, Param } from './base.repository';

/**
 * 기간. **UTC 반열린 구간** `[from, to)` 이다.
 *
 * 관리 화면은 서울 날짜로 고르지만, 저장은 UTC 라 경계를 바꾸는 일은 컨트롤러가 한다
 * ([analytics.controller.ts](../../admin/analytics.controller.ts) `rangeOf`).
 */
export interface Range {
  from: Date;
  to: Date;
}

/** 목록 한 페이지. 컨트롤러가 `pageOf()` 로 만든 것의 limit·offset 이다. */
export interface Slice {
  limit: number;
  offset: number;
}

/** 목록 결과: 조건에 맞는 전체 수 + 이 페이지의 행. */
export interface Paged<T> {
  total: number;
  rows: T[];
}

export interface MessageFilter extends Slice {
  outcome?: string;
  domain?: string;
  /** 발화에 이 글자가 들어간 것만. 대소문자를 가린다 (콜레이션이 _bin). */
  q?: string;
  userId?: string;
}

/**
 * 서울 날짜로 자른 하루. ⚠️ MySQL 시간대 표(CONVERT_TZ)에 기대지 않는다 — HeatWave
 * 에는 그 표가 비어 있을 수 있고, 그러면 NULL 이 나와 하루 전체가 사라진다.
 * 한국은 서머타임이 없으므로 9시간을 더하면 된다.
 */
const KST_DAY = (col: string) => `DATE_FORMAT(DATE_ADD(${col}, INTERVAL 9 HOUR), '%Y-%m-%d')`;

/** 0002 전 행은 outcome 이 NULL 이다. 그때는 검색만 남았다. */
const OUTCOME = "COALESCE(m.outcome, 'search')";

/**
 * 관리 화면 통계. **읽기만 한다.**
 *
 * 노출·클릭은 `recommendation_items` 한 행에 같이 있다 — 클릭 이벤트 표가 따로 없다.
 * 그래서 ⚠️ **클릭은 그 줄이 노출된 날로 센다.** 월요일에 나간 카드를 수요일에 눌러도
 * 월요일 클릭이다. 클릭 시각이 필요하면 `first_clicked_at`/`last_clicked_at` 을 본다
 * (그 사이의 클릭은 세기만 하고 시각은 안 남는다).
 *
 * ⚠️ **관광지 줄은 여기 없다.** 관광지는 노출·클릭을 `attractions` 행의 누적 카운터로
 *    센다(0012) — 기간으로 못 자른다. `GET /api/v1/admin/attractions/stats` 를 쓴다.
 */
@Injectable()
export class AnalyticsRepository extends BaseRepository {
  protected readonly tableName = 'messages';

  constructor(db: MysqlService) {
    super(db);
  }

  // ------------------------------------------------------------ 요약
  async overview(range: Range) {
    const p = [range.from, range.to];
    const [messages, outcomes, domains, newUsers, recs, exposure] = await Promise.all([
      this.selectOne<{ total: number; users: number }>(
        `SELECT COUNT(*) AS total, COUNT(DISTINCT m.user_id) AS users
           FROM messages m WHERE m.created_at >= ? AND m.created_at < ?`,
        p,
        'overview messages',
      ),
      this.select<{ outcome: string; n: number }>(
        `SELECT ${OUTCOME} AS outcome, COUNT(*) AS n
           FROM messages m WHERE m.created_at >= ? AND m.created_at < ?
          GROUP BY ${OUTCOME} ORDER BY n DESC`,
        p,
        'overview outcomes',
      ),
      this.select<{ domain: string; n: number }>(
        `SELECT m.domain AS domain, COUNT(*) AS n
           FROM messages m WHERE m.created_at >= ? AND m.created_at < ?
          GROUP BY m.domain ORDER BY n DESC`,
        p,
        'overview domains',
      ),
      this.selectOne<{ n: number }>(
        'SELECT COUNT(*) AS n FROM users WHERE first_seen_at >= ? AND first_seen_at < ?',
        p,
        'overview new users',
      ),
      this.selectOne<{ total: number; with_items: number; cache_hits: number; avg_latency: number | null }>(
        `SELECT COUNT(*) AS total,
                COALESCE(SUM(item_count > 0), 0) AS with_items,
                COALESCE(SUM(cache_hit), 0) AS cache_hits,
                AVG(latency_ms) AS avg_latency
           FROM recommendations WHERE created_at >= ? AND created_at < ?`,
        p,
        'overview recommendations',
      ),
      this.selectOne<{ impressions: number; clicks: number; clicked_items: number }>(
        `SELECT COUNT(*) AS impressions,
                COALESCE(SUM(ri.click_count), 0) AS clicks,
                COALESCE(SUM(ri.click_count > 0), 0) AS clicked_items
           FROM recommendations r
           JOIN recommendation_items ri ON ri.recommendation_id = r.id
          WHERE r.created_at >= ? AND r.created_at < ?`,
        p,
        'overview exposure',
      ),
    ]);
    if (!messages || !outcomes || !domains || !newUsers || !recs || !exposure) return null;
    return { messages, outcomes, domains, newUsers: newUsers.n, recs, exposure };
  }

  // ------------------------------------------------------------ 일별
  async daily(range: Range) {
    const p = [range.from, range.to];
    const [messages, exposure, newUsers] = await Promise.all([
      this.select<{ day: string; messages: number; users: number; not_understood: number }>(
        `SELECT ${KST_DAY('m.created_at')} AS day,
                COUNT(*) AS messages,
                COUNT(DISTINCT m.user_id) AS users,
                COALESCE(SUM(${OUTCOME} = 'not_understood'), 0) AS not_understood
           FROM messages m WHERE m.created_at >= ? AND m.created_at < ?
          GROUP BY day`,
        p,
        'daily messages',
      ),
      this.select<{ day: string; recommendations: number; impressions: number; clicks: number }>(
        // 추천 수는 DISTINCT 로 센다 — 줄과 조인해서 줄 수만큼 불어나 있다.
        // LEFT JOIN 인 이유: 관광지 추천은 줄을 안 남긴다(0012). 안쪽 조인이면 빠진다.
        `SELECT ${KST_DAY('r.created_at')} AS day,
                COUNT(DISTINCT r.id) AS recommendations,
                COUNT(ri.id) AS impressions,
                COALESCE(SUM(ri.click_count), 0) AS clicks
           FROM recommendations r
           LEFT JOIN recommendation_items ri ON ri.recommendation_id = r.id
          WHERE r.created_at >= ? AND r.created_at < ?
          GROUP BY day`,
        p,
        'daily exposure',
      ),
      this.select<{ day: string; n: number }>(
        `SELECT ${KST_DAY('first_seen_at')} AS day, COUNT(*) AS n
           FROM users WHERE first_seen_at >= ? AND first_seen_at < ?
          GROUP BY day`,
        p,
        'daily new users',
      ),
    ]);
    if (!messages || !exposure || !newUsers) return null;
    return { messages, exposure, newUsers };
  }

  // ------------------------------------------------------------ 발화 목록
  async messages(range: Range, filter: MessageFilter) {
    const where = ['m.created_at >= ?', 'm.created_at < ?'];
    const params: Param[] = [range.from, range.to];
    if (filter.outcome) {
      where.push(`${OUTCOME} = ?`);
      params.push(filter.outcome);
    }
    if (filter.domain) {
      where.push('m.domain = ?');
      params.push(filter.domain);
    }
    if (filter.q) {
      where.push("m.utterance LIKE ? ESCAPE '\\\\'");
      params.push(`%${escapeLike(filter.q)}%`);
    }
    if (filter.userId) {
      where.push('m.user_id = ?');
      params.push(filter.userId);
    }
    const clause = where.join(' AND ');

    const [total, rows] = await Promise.all([
      this.selectOne<{ n: number }>(
        `SELECT COUNT(*) AS n FROM messages m WHERE ${clause}`,
        params,
        'messages count',
      ),
      // 발화 하나에 추천은 많아야 하나다 — 추천을 남기는 respond() 는 발화마다 한 번이고,
      // 뒤에서 새로 찾는 경로(refresh)는 발화 없이(NO_MESSAGE) 남긴다.
      // ⚠️ 그 전제가 깨지면 목록에 같은 발화가 두 번 나온다.
      this.select<MessageListRow>(
        `SELECT m.id, m.user_id, m.created_at, m.utterance, m.domain,
                ${OUTCOME} AS outcome, m.parsed_city,
                r.id AS recommendation_id, r.provider, r.item_count, r.cache_hit, r.latency_ms,
                (SELECT COALESCE(SUM(ri.click_count), 0)
                   FROM recommendation_items ri WHERE ri.recommendation_id = r.id) AS clicks
           FROM messages m
           LEFT JOIN recommendations r ON r.message_id = m.id
          WHERE ${clause}
          ORDER BY m.created_at DESC, m.id DESC
          LIMIT ? OFFSET ?`,
        [...params, filter.limit, filter.offset],
        'messages list',
      ),
    ]);
    if (!total || !rows) return null;
    return { total: total.n, rows };
  }

  /** 발화 한 건과 그 응답의 줄들. 없으면 undefined, DB 실패면 null. */
  async message(id: string) {
    const message = await this.select<MessageListRow & { user_key: string | null }>(
      `SELECT m.id, m.user_id, u.kakao_user_key AS user_key, m.created_at, m.utterance,
              m.domain, ${OUTCOME} AS outcome, m.parsed_city
         FROM messages m LEFT JOIN users u ON u.id = m.user_id
        WHERE m.id = ?`,
      [id],
      'message detail',
    );
    if (!message) return null;
    if (!message.length) return undefined;

    const recs = await this.select<RecommendationDetailRow>(
      `SELECT id, domain, city_slug, provider, item_count, cache_hit, latency_ms, created_at
         FROM recommendations WHERE message_id = ? ORDER BY created_at`,
      [id],
      'message recommendations',
    );
    if (!recs) return null;
    const items = recs.length
      ? await this.select<ItemDetailRow>(
          `SELECT recommendation_id, position, item_name, price, merchant, target_url,
                  click_count, first_clicked_at, last_clicked_at
             FROM recommendation_items WHERE recommendation_id IN (?)
            ORDER BY recommendation_id, position`,
          [recs.map((r) => r.id)],
          'message items',
        )
      : [];
    if (!items) return null;
    return { message: message[0], recs, items };
  }

  // ------------------------------------------------------------ 순위
  /**
   * 많이 눌린 항목.
   *
   * **이름으로 묶는다** (도메인·지역·이름). `source_url` 로 묶으면 항공권은 날짜가 주소에
   * 박혀서 같은 노선이 전부 다른 줄이 된다. 호텔은 모델이 이름 표기를 흔들 수 있지만,
   * 같은 지역의 목록은 캐시(TTL) 동안 같은 행을 돌려쓰므로 대부분 한 줄로 모인다.
   */
  async topItems(range: Range, domain: string | undefined, slice: Slice) {
    const byDomain = domain ? ' AND ri.domain = ?' : '';
    return this.paged<TopItemRow>(
      'top items',
      `SELECT ri.domain, r.city_slug, ri.item_name,
              MAX(ri.merchant) AS merchant,
              COUNT(*) AS impressions,
              COALESCE(SUM(ri.click_count), 0) AS clicks,
              AVG(ri.position) AS avg_position,
              MAX(ri.last_clicked_at) AS last_clicked_at
         FROM recommendations r
         JOIN recommendation_items ri ON ri.recommendation_id = r.id
        WHERE r.created_at >= ? AND r.created_at < ?${byDomain}
        GROUP BY ri.domain, r.city_slug, ri.item_name`,
      // 끝의 셋이 묶음 키다 — 동점이 페이지 경계에 걸려도 줄이 겹치거나 빠지지 않는다.
      'clicks DESC, impressions DESC, domain, city_slug, item_name',
      domain ? [range.from, range.to, domain] : [range.from, range.to],
      slice,
    );
  }

  /** 카드 몇 번째 줄이 눌리는가. 순서를 바꿀 근거다. 줄 수만큼이라 페이지가 없다. */
  async positions(range: Range, domain: string | undefined) {
    const byDomain = domain ? ' AND ri.domain = ?' : '';
    return this.select<{ position: number; impressions: number; clicks: number }>(
      `SELECT ri.position, COUNT(*) AS impressions, COALESCE(SUM(ri.click_count), 0) AS clicks
         FROM recommendations r
         JOIN recommendation_items ri ON ri.recommendation_id = r.id
        WHERE r.created_at >= ? AND r.created_at < ?${byDomain}
        GROUP BY ri.position ORDER BY ri.position`,
      domain ? [range.from, range.to, domain] : [range.from, range.to],
      'positions',
    );
  }

  /** 많이 물은 지역. 되묻기(ask_city)는 나라를 말한 것이라 따로 센다. */
  async topPlaces(range: Range, domain: string | undefined, slice: Slice) {
    const byDomain = domain ? ' AND m.domain = ?' : '';
    const page = await this.paged<{ domain: string; slug: string; searches: number; users: number }>(
      'top places',
      `SELECT m.domain, m.parsed_city AS slug, COUNT(*) AS searches, COUNT(DISTINCT m.user_id) AS users
         FROM messages m
        WHERE m.created_at >= ? AND m.created_at < ?
          AND m.parsed_city IS NOT NULL AND ${OUTCOME} = 'search'${byDomain}
        GROUP BY m.domain, m.parsed_city`,
      'searches DESC, domain, slug',
      domain ? [range.from, range.to, domain] : [range.from, range.to],
      slice,
    );
    if (!page) return null;
    return { ...page, names: await this.placeNames(page.rows.map((r) => r.slug)) };
  }

  /** 같은 문장끼리. outcome 을 걸면 "자주 못 알아들은 말" 이 된다. */
  async topUtterances(range: Range, outcome: string | undefined, slice: Slice) {
    const byOutcome = outcome ? ` AND ${OUTCOME} = ?` : '';
    return this.paged<{ utterance: string; outcome: string; n: number; users: number; last_at: DbTime }>(
      'top utterances',
      `SELECT m.utterance, ${OUTCOME} AS outcome, COUNT(*) AS n,
              COUNT(DISTINCT m.user_id) AS users, MAX(m.created_at) AS last_at
         FROM messages m
        WHERE m.created_at >= ? AND m.created_at < ?${byOutcome}
        GROUP BY m.utterance, ${OUTCOME}`,
      'n DESC, last_at DESC, utterance, outcome',
      outcome ? [range.from, range.to, outcome] : [range.from, range.to],
      slice,
    );
  }

  /** 기간 안에 많이 말한 사람. 카카오 키는 채널별 익명 키라 개인을 특정하지 못한다. */
  async topUsers(range: Range, slice: Slice) {
    return this.paged<{ user_id: string; user_key: string | null; messages: number; first_seen_at: DbTime | null; last_at: DbTime }>(
      'top users',
      `SELECT m.user_id, u.kakao_user_key AS user_key, COUNT(*) AS messages,
              MIN(u.first_seen_at) AS first_seen_at, MAX(m.created_at) AS last_at
         FROM messages m LEFT JOIN users u ON u.id = m.user_id
        WHERE m.created_at >= ? AND m.created_at < ? AND m.user_id IS NOT NULL
        GROUP BY m.user_id, u.kakao_user_key`,
      'messages DESC, user_id',
      [range.from, range.to],
      slice,
    );
  }

  // ------------------------------------------------------------ 내부
  /**
   * 묶음 쿼리 한 페이지 + 전체 묶음 수.
   *
   * 전체 수는 **같은 쿼리를 감싸서** 센다. 따로 쓰면 언젠가 조건이 갈려서, 화면의
   * "총 137건" 과 실제로 넘겨 볼 수 있는 줄 수가 달라진다.
   *
   * ⚠️ `order` 는 **유일한 키로 끝나야 한다.** 동점끼리 순서가 매번 달라지면 페이지를
   *    넘길 때 같은 줄이 두 번 나오거나 한 줄이 아예 안 나온다 ([docs/PAGINATION.md]).
   */
  private async paged<T>(
    op: string,
    sql: string,
    order: string,
    params: Param[],
    slice: Slice,
  ): Promise<Paged<T> | null> {
    const [total, rows] = await Promise.all([
      this.selectOne<{ n: number }>(`SELECT COUNT(*) AS n FROM (${sql}) AS t`, params, `${op} count`),
      this.select<T>(`${sql}\n ORDER BY ${order}\n LIMIT ? OFFSET ?`, [...params, slice.limit, slice.offset], op),
    ]);
    if (!total || !rows) return null;
    return { total: total.n, rows };
  }

  /** slug → 이름. 같은 slug 가 여러 kind 로 있으면 도시를 고른다. */
  private async placeNames(slugs: string[]): Promise<Map<string, string>> {
    const names = new Map<string, string>();
    if (!slugs.length) return names;
    const rows = await this.select<{ slug: string; canonical_name: string; kind: string }>(
      'SELECT slug, canonical_name, kind FROM places WHERE slug IN (?)',
      [[...new Set(slugs)]],
      'place names',
    );
    for (const row of rows ?? []) {
      if (!names.has(row.slug) || row.kind === 'city') names.set(row.slug, row.canonical_name);
    }
    return names;
  }
}

export interface MessageListRow {
  id: string;
  user_id: string | null;
  created_at: DbTime;
  utterance: string;
  domain: string;
  outcome: string;
  parsed_city: string | null;
  recommendation_id?: string | null;
  provider?: string | null;
  item_count?: number | null;
  cache_hit?: boolean | null;
  latency_ms?: number | null;
  clicks?: number | null;
}

export interface RecommendationDetailRow {
  id: string;
  domain: string;
  city_slug: string | null;
  provider: string;
  item_count: number;
  cache_hit: boolean;
  latency_ms: number | null;
  created_at: DbTime;
}

export interface ItemDetailRow {
  recommendation_id: string;
  position: number;
  item_name: string;
  price: number | null;
  merchant: string | null;
  target_url: string;
  click_count: number;
  first_clicked_at: DbTime | null;
  last_clicked_at: DbTime | null;
}

export interface TopItemRow {
  domain: string | null;
  city_slug: string | null;
  item_name: string;
  merchant: string | null;
  impressions: number;
  clicks: number;
  avg_position: number;
  last_clicked_at: DbTime | null;
}

/** LIKE 의 `%`·`_` 를 글자 그대로. 안 하면 "100%" 검색이 전부를 돌려준다. */
export function escapeLike(raw: string): string {
  return raw.replace(/[\\%_]/g, (c) => `\\${c}`);
}
