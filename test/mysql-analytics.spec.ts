import { join } from 'node:path';

import { createConnection } from 'mysql2/promise';

import { AppConfig, loadConfig } from '../src/config/app.config';
import { runMigrations } from '../src/migrate';
import { AnalyticsController } from '../src/modules/admin/analytics.controller';
import { MYSQL_POOL_DEFAULTS, MysqlService } from '../src/modules/database/mysql.service';
import { AnalyticsRepository } from '../src/modules/database/repositories/analytics.repository';
import { MessagesRepository } from '../src/modules/database/repositories/messages.repository';

/**
 * 관리 통계 SQL 을 **진짜 MySQL 에 대고** 돌린다 (mysql-repositories.spec.ts 와 같은 조건).
 *
 * MYSQL_TEST_HOST 가 있을 때만 돈다. ⚠️ 테스트 DB 를 통째로 비운다 — 운영 DB 를 가리키지 마라.
 * 다른 통합 테스트와 숫자가 섞이지 않게 **DB 이름을 따로 쓴다.**
 */
const HOST = process.env.MYSQL_TEST_HOST;
const suite = HOST ? describe : describe.skip;

suite('관리 통계 (MySQL 통합)', () => {
  const database = `${process.env.MYSQL_TEST_DATABASE ?? 'gajago_test'}_analytics`;
  const config: AppConfig = {
    ...loadConfig(),
    mysqlHost: HOST ?? '',
    mysqlPort: Number(process.env.MYSQL_TEST_PORT ?? 3306),
    mysqlUser: process.env.MYSQL_TEST_USER ?? 'root',
    mysqlPassword: process.env.MYSQL_TEST_PASSWORD ?? '',
    mysqlDatabase: database,
    mysqlPoolSize: 5,
  };
  const db = new MysqlService(config);
  const controller = new AnalyticsController(new AnalyticsRepository(db));
  const messages = new MessagesRepository(db);
  const quiet = { log: () => undefined, warn: () => undefined };
  const sql = (q: string, p: unknown[] = []) => db.getPool()!.query(q, p);

  // 기간: 서울 12-11 ~ 12-12 = UTC 12-10T15:00 ~ 12-12T15:00
  const period = ['2026-12-11', '2026-12-12'] as const;
  const at = (iso: string) => new Date(iso);

  beforeAll(async () => {
    const conn = await createConnection({
      host: config.mysqlHost,
      port: config.mysqlPort,
      user: config.mysqlUser,
      password: config.mysqlPassword,
      ...MYSQL_POOL_DEFAULTS,
    });
    await conn.query(`DROP DATABASE IF EXISTS \`${database}\``);
    await conn.query(`CREATE DATABASE \`${database}\``);
    await conn.query(`USE \`${database}\``);
    await runMigrations(conn, join(__dirname, '../db/mysql'), quiet);
    await conn.end();

    await sql(
      `INSERT INTO users (id, kakao_user_key, first_seen_at) VALUES
        ('u1', 'key-1', ?), ('u2', 'key-2', ?)`,
      [at('2026-12-10T16:00:00Z'), at('2026-12-01T00:00:00Z')],
    );
    await sql("INSERT INTO places (canonical_name, slug, kind) VALUES ('오사카', 'osaka', 'city')");

    // 레포지토리로 넣어서 outcome 칸이 실제로 써지는지까지 본다.
    await messages.log({ id: 'm2', userId: 'u1', domain: 'none', utterance: '안녕', outcome: 'not_understood' });
    await sql('UPDATE messages SET created_at = ? WHERE id = ?', [at('2026-12-11T03:00:00Z'), 'm2']);

    await sql(
      `INSERT INTO messages (id, user_id, domain, utterance, parsed_city, outcome, created_at) VALUES
        ('m0', 'u1', 'hotel',  '오사카 호텔', 'osaka',  'search', ?),
        ('m1', 'u1', 'hotel',  '오사카 호텔', 'osaka',  'search', ?),
        ('m3', 'u2', 'flight', '다낭 항공권', 'danang', 'search', ?),
        ('m4', 'u2', 'hotel',  '오사카 호텔', 'osaka',  NULL,     ?)`,
      [
        at('2026-12-10T14:59:00Z'), // 서울 12-10 23:59 — 기간 밖
        at('2026-12-10T15:30:00Z'), // 서울 12-11 00:30
        at('2026-12-11T16:00:00Z'), // 서울 12-12 01:00
        at('2026-12-12T01:00:00Z'), // 서울 12-12 10:00 — 0002 전 행(outcome NULL)
      ],
    );
    await sql(
      `INSERT INTO recommendations (id, user_id, message_id, domain, city_slug, provider, item_count, cache_hit, latency_ms, created_at) VALUES
        ('r1', 'u1', 'm1', 'hotel',  'osaka',  'ai', 2, false, 100, ?),
        ('r3', 'u2', 'm3', 'flight', 'danang', 'ai', 1, true,  300, ?),
        ('r4', 'u2', 'm4', 'hotel',  'osaka',  'ai', 0, false, 0,   ?)`,
      [at('2026-12-10T15:30:01Z'), at('2026-12-11T16:00:01Z'), at('2026-12-12T01:00:01Z')],
    );
    await sql(
      `INSERT INTO recommendation_items (recommendation_id, domain, position, click_id, item_name, target_url, click_count, last_clicked_at) VALUES
        ('r1', 'hotel',  0, 'c1', '호텔A',   'https://x/a', 3, ?),
        ('r1', 'hotel',  1, 'c2', '호텔B',   'https://x/b', 0, NULL),
        ('r3', 'flight', 0, 'c3', '대한항공', 'https://x/k', 1, ?)`,
      [at('2026-12-11T00:00:00Z'), at('2026-12-12T00:00:00Z')],
    );
  });

  afterAll(() => db.onModuleDestroy());

  it('요약 — 기간 밖은 빠지고, outcome 이 NULL 인 옛 행은 search 로 센다', async () => {
    const res = await controller.overview(...period);
    expect(res.period).toEqual({ from: '2026-12-11', to: '2026-12-12' });
    expect(res.messages).toEqual({
      total: 4,
      users: 2,
      newUsers: 1,
      outcomes: { search: 3, not_understood: 1 },
      domains: { hotel: 2, flight: 1, none: 1 },
    });
    expect(res.results).toEqual({
      recommendations: 3,
      withItems: 2,
      emptyRate: 33.3,
      cacheHitRate: 33.3,
      avgLatencyMs: 133,
    });
    expect(res.clicks).toEqual({ impressions: 3, clicks: 4, clickedItems: 2, ctr: 133.3 });
  });

  it('일별 — 서울 날짜로 자른다', async () => {
    const res = await controller.daily(...period);
    expect(res.days).toEqual([
      { day: '2026-12-11', messages: 2, users: 1, newUsers: 1, notUnderstood: 1, recommendations: 1, impressions: 2, clicks: 3, ctr: 150 },
      { day: '2026-12-12', messages: 2, users: 1, newUsers: 0, notUnderstood: 0, recommendations: 2, impressions: 1, clicks: 1, ctr: 100 },
    ]);
  });

  it('발화 목록 — 최신순, 응답 요약이 붙고, 필터가 먹는다', async () => {
    const all = await controller.messages(...period);
    expect(all.pagination).toEqual({ page: 1, pageSize: 20, total: 4, totalPages: 1, hasNext: false });
    expect(all.items.map((m) => [m.id, m.outcome, m.result?.clicks ?? null])).toEqual([
      ['m4', 'search', 0],
      ['m3', 'search', 1],
      ['m2', 'not_understood', null],
      ['m1', 'search', 3],
    ]);
    expect(all.items[3].result).toEqual({
      recommendationId: 'r1', provider: 'ai', itemCount: 2, cacheHit: false, latencyMs: 100, clicks: 3,
    });

    expect((await controller.messages(...period, 'search')).pagination.total).toBe(3);
    expect((await controller.messages(...period, undefined, 'flight')).pagination.total).toBe(1);
    expect((await controller.messages(...period, undefined, undefined, '오사카')).pagination.total).toBe(2);
    expect((await controller.messages(...period, undefined, undefined, '%')).pagination.total).toBe(0);
    expect((await controller.messages(...period, undefined, undefined, undefined, 'u2')).pagination.total).toBe(2);
    const page = await controller.messages(...period, undefined, undefined, undefined, undefined, '2', '1');
    expect(page.items.map((m) => m.id)).toEqual(['m3']);
    expect(page.pagination).toEqual({ page: 2, pageSize: 1, total: 4, totalPages: 4, hasNext: true });
  });

  /**
   * ⚠️ **동점이 페이지 경계에 걸려도 줄이 겹치거나 빠지지 않는다.** 정렬이 유일한 키로
   *    끝나야 지켜진다 (docs/PAGINATION.md). 한 줄씩 넘겨 모은 것이 한 번에 받은 것과 같아야 한다.
   */
  it('페이지를 한 줄씩 넘겨도 한 번에 받은 것과 같다 — 동점에서 겹치거나 빠지지 않는다', async () => {
    const collect = async (fetch: (page: string) => Promise<{ items: unknown[]; pagination: { hasNext: boolean } }>) => {
      const out: unknown[] = [];
      for (let p = 1; ; p++) {
        const res = await fetch(String(p));
        out.push(...res.items);
        if (!res.pagination.hasNext) return out;
      }
    };
    const none = undefined;
    const pairs: [string, () => Promise<unknown[]>, () => Promise<unknown[]>][] = [
      ['messages',
        async () => (await controller.messages(...period)).items,
        () => collect((p) => controller.messages(...period, none, none, none, none, p, '1'))],
      ['top/items',
        async () => (await controller.topItems(...period)).items,
        () => collect((p) => controller.topItems(...period, none, p, '1'))],
      ['top/places',
        async () => (await controller.topPlaces(...period)).items,
        () => collect((p) => controller.topPlaces(...period, none, p, '1'))],
      ['top/utterances',
        async () => (await controller.topUtterances(...period)).items,
        () => collect((p) => controller.topUtterances(...period, none, p, '1'))],
      ['top/users',
        async () => (await controller.topUsers(...period)).items,
        () => collect((p) => controller.topUsers(...period, p, '1'))],
    ];
    for (const [name, whole, oneByOne] of pairs) {
      expect({ name, items: await oneByOne() }).toEqual({ name, items: await whole() });
    }
  });

  it('마지막 페이지 뒤는 빈 목록이고, 전체 수는 그대로다', async () => {
    const past = await controller.topUsers(...period, '99', '10');
    expect(past.items).toEqual([]);
    expect(past.pagination).toEqual({ page: 99, pageSize: 10, total: 2, totalPages: 1, hasNext: false });
  });

  it('발화 한 건 — 줄과 줄마다의 클릭', async () => {
    const res = await controller.message('m1');
    // 카카오 사용자 키는 관리 화면에 내보내지 않는다 — 사람은 userId 로만.
    expect(res.userId).toBe('u1');
    expect(JSON.stringify(res)).not.toContain('key-1');
    expect(res.recommendations).toHaveLength(1);
    expect(res.recommendations[0].items.map((i) => [i.position, i.name, i.clicks])).toEqual([
      [0, '호텔A', 3],
      [1, '호텔B', 0],
    ]);
  });

  it('순위 — 항목·줄 위치·지역·문장·사용자', async () => {
    const items = await controller.topItems(...period);
    expect(items.items.map((i) => [i.name, i.clicks, i.impressions])).toEqual([
      ['호텔A', 3, 1],
      ['대한항공', 1, 1],
      ['호텔B', 0, 1],
    ]);
    expect((await controller.topItems(...period, 'flight')).items).toHaveLength(1);

    const positions = await controller.positions(...period);
    expect(positions.items).toEqual([
      { position: 0, impressions: 2, clicks: 4, ctr: 200 },
      { position: 1, impressions: 1, clicks: 0, ctr: 0 },
    ]);

    const places = await controller.topPlaces(...period);
    expect(places.items[0]).toEqual({ domain: 'hotel', slug: 'osaka', name: '오사카', searches: 2, users: 2 });
    // 사전에 없는 slug 는 slug 그대로
    expect(places.items[1]).toMatchObject({ slug: 'danang', name: 'danang' });

    const failed = await controller.topUtterances(...period, 'not_understood');
    expect(failed.items).toEqual([
      expect.objectContaining({ utterance: '안녕', outcome: 'not_understood', count: 1, users: 1 }),
    ]);
    expect((await controller.topUtterances(...period)).items[0]).toMatchObject({ utterance: '오사카 호텔', count: 2 });

    const users = await controller.topUsers(...period);
    expect(users.items.map((u) => [u.id, u.messages])).toEqual(
      expect.arrayContaining([['u1', 2], ['u2', 2]]),
    );
    expect(JSON.stringify(users)).not.toMatch(/key-\d/);
  });
});
