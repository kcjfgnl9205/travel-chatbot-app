import { join } from 'node:path';

import { createConnection } from 'mysql2/promise';

import { AppConfig, loadConfig } from '../src/config/app.config';
import { MYSQL_POOL_DEFAULTS, MysqlService } from '../src/modules/database/mysql.service';
import { AffiliateLinksRepository } from '../src/modules/database/repositories/affiliate-links.repository';
import { AttractionsRepository } from '../src/modules/database/repositories/attractions.repository';
import { IntentCacheRepository } from '../src/modules/database/repositories/intent-cache.repository';
import { MessagesRepository } from '../src/modules/database/repositories/messages.repository';
import {
  PlaceAliasesRepository,
  PlacesRepository,
} from '../src/modules/database/repositories/places.repository';
import {
  RecommendationItemsRepository,
  RecommendationsRepository,
} from '../src/modules/database/repositories/recommendations.repository';
import { SearchResultsRepository } from '../src/modules/database/repositories/search-results.repository';
import { UsersRepository } from '../src/modules/database/repositories/users.repository';
import { PlaceDraft } from '../src/modules/places/places.types';
import { SearchMeta } from '../src/modules/search/search.types';
import { readFileSync } from 'node:fs';

import { runMigrations, splitStatements } from '../src/migrate';

/**
 * **진짜 MySQL 에 대고** 레포지토리를 돌린다.
 *
 * 다른 테스트는 전부 DB 없는 no-op 모드라, SQL 이 틀려도(예약어 `rank`, 시간대,
 * 중복 무시 판정) 통과한다. 그런 건 실제 서버에서만 드러난다.
 *
 * MYSQL_TEST_HOST 가 있을 때만 돈다. ⚠️ **테스트 DB 를 통째로 비운다** — 운영 DB 를
 * 가리키지 마라. 로컬에서:
 *
 *   MYSQL_TEST_HOST=127.0.0.1 MYSQL_TEST_PORT=3307 MYSQL_TEST_USER=root \
 *   MYSQL_TEST_DATABASE=gajago_test npx jest mysql-repositories
 */
const HOST = process.env.MYSQL_TEST_HOST;
const suite = HOST ? describe : describe.skip;

suite('MySQL 레포지토리 (통합)', () => {
  const database = process.env.MYSQL_TEST_DATABASE ?? 'gajago_test';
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

  const users = new UsersRepository(db);
  const messages = new MessagesRepository(db);
  const recs = new RecommendationsRepository(db);
  const items = new RecommendationItemsRepository(db);
  const links = new AffiliateLinksRepository(db);
  const intents = new IntentCacheRepository(db);
  const places = new PlacesRepository(db);
  const aliases = new PlaceAliasesRepository(db);
  const search = new SearchResultsRepository(db);
  const attractions = new AttractionsRepository(db);

  const quiet = { log: () => undefined, warn: () => undefined };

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
  });

  afterAll(() => db.onModuleDestroy());

  const draft = (over: Partial<PlaceDraft>): PlaceDraft => ({
    canonicalName: '오사카',
    slug: 'osaka',
    countryCode: 'JP',
    kind: 'city',
    iata: 'KIX',
    parentId: null,
    rank: null,
    blurb: null,
    ...over,
  });

  // ------------------------------------------------------------ 마이그레이션
  it('마이그레이션을 다시 돌리면 아무것도 안 한다', async () => {
    const conn = await createConnection({
      host: config.mysqlHost,
      port: config.mysqlPort,
      user: config.mysqlUser,
      password: config.mysqlPassword,
      database,
      ...MYSQL_POOL_DEFAULTS,
    });
    expect(await runMigrations(conn, join(__dirname, '../db/mysql'), quiet)).toBe(0);
    await conn.end();
  });

  /**
   * 0006 — 사전 경로로 들어와 나라가 빈 도시 행을 채운다. 빈 DB 에서는 채울 행이 없어
   * 마이그레이션만 돌려서는 아무것도 확인이 안 되므로, 옛 운영 DB 모양을 만들고 다시 돌린다.
   */
  it('0006: 빈 나라만 사전 값으로 채우고, 세부 지역은 부모를 따른다', async () => {
    const pool = db.getPool()!;
    await pool.query(
      `INSERT INTO places (canonical_name, slug, kind, country_code) VALUES
        ('도쿄', 'tokyo', 'city', NULL), ('교토', 'kyoto', 'city', 'XX'), ('어딘가', 'nowhere-0006', 'city', NULL)`,
    );
    await pool.query(
      `INSERT INTO places (canonical_name, slug, kind, country_code, parent_id)
       SELECT '신주쿠', 'shinjuku', 'area', NULL, id FROM places WHERE slug = 'tokyo' AND kind = 'city'`,
    );

    const sql = readFileSync(join(__dirname, '../db/mysql/0006_places_country_backfill.sql'), 'utf8');
    for (let round = 0; round < 2; round++) {
      // 두 번 돌려도 같다 — 배포가 중간에 끊겨 다시 돌아도 안전해야 한다.
      for (const statement of splitStatements(sql)) await pool.query(statement);
    }

    const [rows]: any = await pool.query(
      "SELECT slug, country_code FROM places WHERE slug IN ('tokyo', 'kyoto', 'nowhere-0006', 'shinjuku') ORDER BY slug",
    );
    expect(rows.map((r: any) => [r.slug, r.country_code])).toEqual([
      ['kyoto', 'XX'], // 이미 있던 값(모델·손)은 건드리지 않는다
      ['nowhere-0006', null], // 사전에 없는 도시는 그대로
      ['shinjuku', 'JP'], // 부모 도시를 따른다
      ['tokyo', 'JP'],
    ]);
  });

  /**
   * 사람이 고친 나라는 같은 도시가 다시 등록돼도 남는다 — upsert 가 나라를 빈 칸일 때만 채운다.
   * 다른 칸(이름·공항)은 지금처럼 새 값으로 덮는다.
   */
  it('지역 upsert: 나라는 비었을 때만 채우고, 관리 화면에서 고친 나라는 지켜진다', async () => {
    const draftOf = (countryCode: string | null, iata: string | null) =>
      draft({ canonicalName: '호이안', slug: 'hoi-an-upsert', countryCode, iata });

    const first = await places.upsert(draftOf(null, null));
    expect(first?.countryCode).toBeNull();
    expect((await places.upsert(draftOf('VN', 'DAD')))?.countryCode).toBe('VN'); // 빈 칸은 채운다

    expect(await places.setCountry(first!.id, 'KH')).toBe(1); // 사람이 고침
    const again = await places.upsert(draftOf('VN', 'XXX'));
    expect(again).toMatchObject({ countryCode: 'KH', iata: 'XXX' }); // 나라는 지키고 공항은 덮는다

    const listed = await places.adminList({ q: 'hoi-an-upsert' }, { limit: 10, offset: 0 });
    expect(listed?.rows.map((r) => [r.canonical_name, r.country_code, Number(r.attractions)])).toEqual([
      ['호이안', 'KH', 0],
    ]);
    expect((await places.adminList({ q: 'hoi-an-upsert', countryCode: 'VN' }, { limit: 10, offset: 0 }))?.total).toBe(0);
    expect(
      (await places.adminList({ q: 'hoi-an-upsert', dictionary: { slugs: ['osaka'], inside: false } }, { limit: 10, offset: 0 }))
        ?.total,
    ).toBe(1);
    expect(await places.adminFind(999_999)).toBeUndefined();
  });

  // ------------------------------------------------------------ 사용자
  it('같은 사람은 같은 행, 대소문자가 다르면 다른 사람이다', async () => {
    const a = await users.getOrCreate('UserKey');
    users.clearMemory();
    const again = await users.getOrCreate('UserKey');
    const other = await users.getOrCreate('userkey');
    expect(a?.id).toBeTruthy();
    expect(again?.id).toBe(a?.id);
    expect(other?.id).not.toBe(a?.id);
    expect(a?.first_seen_at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  });

  it('시각은 UTC 로 들어간다 — 기본값(CURRENT_TIMESTAMP)도 지금 시각과 맞는다', async () => {
    const before = Date.now();
    users.clearMemory();
    const row = await users.getOrCreate(`tz-${before}`);
    const at = Date.parse(String(row?.first_seen_at));
    expect(Math.abs(at - before)).toBeLessThan(5_000);
  });

  it('메시지가 기록될 때마다 그 사람의 last_seen_at · message_count 가 오른다', async () => {
    users.clearMemory();
    const user = await users.getOrCreate('active-user');
    expect(user?.message_count).toBe(0);

    const before = Date.now();
    await messages.log({ userId: user!.id, domain: 'none', utterance: '안녕', outcome: 'usage_guide' });
    await messages.log({ userId: user!.id, domain: 'hotel', utterance: '오사카 호텔' });
    // 사용자 없는 메시지는 아무도 올리지 않는다.
    await messages.log({ userId: null, domain: 'none', utterance: '익명' });

    const [rows]: any = await db
      .getPool()!
      .query('SELECT first_seen_at, last_seen_at, message_count FROM users WHERE id = ?', [user!.id]);
    expect(rows[0].message_count).toBe(2);
    expect(Math.abs(new Date(rows[0].last_seen_at).getTime() - before)).toBeLessThan(5_000);
    expect(new Date(rows[0].last_seen_at).getTime()).toBeGreaterThanOrEqual(
      new Date(rows[0].first_seen_at).getTime(),
    );
  });

  /**
   * 0007 — 갱신이 없던 시절의 행(가입 시각·0)을 messages 로 다시 센다.
   * 두 번 돌려도 같아야 한다(배포가 중간에 끊겨 다시 돌 수 있다).
   */
  it('0007: message_count · last_seen_at 을 messages 로 다시 세고, 메시지 없는 사람은 그대로 둔다', async () => {
    const pool = db.getPool()!;
    await pool.query(
      `INSERT INTO users (id, kakao_user_key, first_seen_at, last_seen_at, message_count) VALUES
        ('00000000-0000-0000-0000-000000000701', 'old-talker', '2026-10-01 00:00:00', '2026-10-01 00:00:00', 0),
        ('00000000-0000-0000-0000-000000000702', 'old-silent', '2026-10-02 00:00:00', '2026-10-02 00:00:00', 0)`,
    );
    await pool.query(
      `INSERT INTO messages (id, user_id, domain, utterance, created_at) VALUES
        (UUID(), '00000000-0000-0000-0000-000000000701', 'hotel', 'a', '2026-10-01 01:00:00'),
        (UUID(), '00000000-0000-0000-0000-000000000701', 'hotel', 'b', '2026-11-05 09:30:00'),
        (UUID(), '00000000-0000-0000-0000-000000000701', 'none',  'c', '2026-10-20 00:00:00')`,
    );

    const sql = readFileSync(join(__dirname, '../db/mysql/0007_users_activity_backfill.sql'), 'utf8');
    for (let round = 0; round < 2; round++) {
      for (const statement of splitStatements(sql)) await pool.query(statement);
    }

    const [rows]: any = await pool.query(
      `SELECT kakao_user_key, message_count,
              DATE_FORMAT(last_seen_at, '%Y-%m-%d %H:%i:%s') AS last_seen
         FROM users WHERE kakao_user_key IN ('old-talker', 'old-silent') ORDER BY kakao_user_key`,
    );
    expect(rows.map((r: any) => [r.kakao_user_key, r.message_count, r.last_seen])).toEqual([
      ['old-silent', 0, '2026-10-02 00:00:00'],
      ['old-talker', 3, '2026-11-05 09:30:00'],
    ]);
  });

  it('관리 화면 사용자 목록·상세 — 키 앞부분 검색, 정렬, 활동 요약', async () => {
    const pool = db.getPool()!;
    await pool.query(
      `INSERT INTO users (id, kakao_user_key, first_seen_at, last_seen_at, message_count) VALUES
        ('00000000-0000-0000-0000-000000000801', 'adm%Key-1', '2026-12-01 00:00:00', '2026-12-10 00:00:00', 3),
        ('00000000-0000-0000-0000-000000000802', 'admXKey-2', '2026-12-05 00:00:00', '2026-12-18 00:00:00', 1),
        ('00000000-0000-0000-0000-000000000803', 'adm%Key-3', '2026-12-07 00:00:00', '2026-12-08 00:00:00', 9)`,
    );
    const ids = (r: any) => r?.rows.map((u: any) => u.id.slice(-3));
    const slice = { limit: 10, offset: 0 };

    // % 는 글자 그대로 찾는다 (LIKE 와일드카드로 새지 않는다). 대소문자를 가린다.
    expect(ids(await users.adminList({ q: 'adm%', sort: 'lastSeen' }, slice))).toEqual(['801', '803']);
    expect(ids(await users.adminList({ q: 'ADM', sort: 'lastSeen' }, slice))).toEqual([]);
    expect(ids(await users.adminList({ q: 'adm', sort: 'lastSeen' }, slice))).toEqual(['802', '801', '803']);
    expect(ids(await users.adminList({ q: 'adm', sort: 'messages' }, slice))).toEqual(['803', '801', '802']);
    expect(ids(await users.adminList({ q: 'adm', sort: 'firstSeen' }, slice))).toEqual(['803', '802', '801']);
    // users.id 그대로도 찾는다.
    const byId = await users.adminList({ q: '00000000-0000-0000-0000-000000000802', sort: 'lastSeen' }, slice);
    expect([byId?.total, ids(byId)]).toEqual([1, ['802']]);

    const id = '00000000-0000-0000-0000-000000000801';
    await messages.log({ id: '00000000-0000-0000-0000-0000000008a1', userId: id, domain: 'hotel', utterance: '오사카 호텔' });
    await messages.log({ id: '00000000-0000-0000-0000-0000000008a2', userId: id, domain: 'none', utterance: '안녕' });
    await pool.query("UPDATE messages SET created_at = '2026-12-01 00:00:00' WHERE id LIKE '%8a1'");
    const rec = await recs.create({
      userId: id,
      messageId: '00000000-0000-0000-0000-0000000008a1',
      domain: 'hotel',
      citySlug: 'osaka',
      provider: 'ai',
      itemCount: 2,
      cacheHit: false,
    });
    await pool.query(
      `INSERT INTO recommendation_items (recommendation_id, domain, position, click_id, item_name, target_url, click_count) VALUES
        (?, 'hotel', 0, 'adm-c1', 'A', 'https://x/a', 3), (?, 'hotel', 1, 'adm-c2', 'B', 'https://x/b', 1)`,
      [rec!.id, rec!.id],
    );

    const detail = await users.adminFind(id);
    expect(detail?.user.message_count).toBe(5); // 3 + 메시지 두 번
    expect(detail?.domains).toEqual([
      { domain: 'hotel', n: 1 },
      { domain: 'none', n: 1 },
    ]);
    expect([detail?.recommendations, detail?.clicks]).toEqual([1, 4]);
    expect(detail?.lastUtterance?.utterance).toBe('안녕');

    const quietUser = await users.adminFind('00000000-0000-0000-0000-000000000803');
    expect([quietUser?.domains, quietUser?.recommendations, quietUser?.clicks, quietUser?.lastUtterance]).toEqual([
      [],
      0,
      0,
      null,
    ]);
    expect(await users.adminFind('nope')).toBeUndefined();
  });

  // ------------------------------------------------------------ 노출·클릭
  it('메시지 → 노출 → 줄을 남기고, 클릭이 카운터를 올리며 목적지를 돌려준다', async () => {
    const user = await users.getOrCreate('clicker');
    const msg = await messages.log({
      userId: user!.id,
      domain: 'hotel',
      utterance: '오사카 호텔',
      params: { a: 1 },
      rawPayload: { nested: { ok: true } },
    });
    const rec = await recs.create({
      userId: user!.id,
      messageId: msg!.id,
      domain: 'hotel',
      citySlug: 'osaka',
      provider: 'ai',
      itemCount: 1,
      cacheHit: true,
    });
    const saved = await items.createMany([
      {
        recommendation_id: rec!.id,
        domain: 'hotel',
        position: 0,
        click_id: 'click-1',
        target_url: 'https://example.com/h/1',
        source_url: 'https://example.com/h/1',
        item_name: '호텔 하나',
        price: 120000,
        merchant: 'agoda',
        image_url: null,
        affiliate_link_id: null,
      },
    ]);
    expect(saved).toHaveLength(1);

    const first = await items.registerClick('click-1');
    const second = await items.registerClick('click-1');
    expect(first).toEqual({
      target_url: 'https://example.com/h/1',
      source_url: 'https://example.com/h/1',
      merchant: 'agoda',
      recommendation_id: rec!.id,
      item_name: '호텔 하나',
      click_count: 1,
    });
    expect(second?.click_count).toBe(2);
    expect(await items.registerClick('nope')).toBeNull();
  });

  it('없는 부모를 문 줄은 실패(null)로 돌아온다 — 조용히 삼키지 않는다', async () => {
    const res = await items.createMany([
      {
        recommendation_id: '00000000-0000-0000-0000-000000000000',
        click_id: 'orphan',
        target_url: 'x',
        item_name: 'x',
      },
    ]);
    expect(res).toBeNull();
  });

  // ------------------------------------------------------------ 제휴 링크
  it('변환 결과를 upsert 하고, 같은 주소를 다시 넣어도 id 가 유지된다', async () => {
    const url = `https://example.com/very/long/${'x'.repeat(1500)}`;
    const first = await links.upsertMany(
      [{ partner: 'adpick', source_url: url, affiliate_url: 'https://adpick/1', status: 'ok', commission_per: 3.5, raw_response: { a: 1 }, converted_at: new Date().toISOString() }],
      30,
    );
    const again = await links.upsertMany(
      [{ partner: 'adpick', source_url: url, affiliate_url: 'https://adpick/2', status: 'ok' }],
      30,
    );
    expect(again.get(url)?.id).toBe(first.get(url)?.id);
    expect(again.get(url)?.affiliate_url).toBe('https://adpick/2');
    expect(first.get(url)?.commission_per).toBe(3.5);

    const usable = await links.findUsable([url, 'https://unknown']);
    expect([...usable.keys()]).toEqual([url]);
  });

  it('만료된 링크는 재사용하지 않는다', async () => {
    const url = 'https://example.com/expired';
    await links.upsertMany([{ partner: 'adpick', source_url: url, affiliate_url: 'a', status: 'ok' }], 0);
    await db.getPool()!.query('UPDATE affiliate_links SET expires_at = ? WHERE source_url = ?', [new Date(Date.now() - 1000), url]);
    expect((await links.findUsable([url])).size).toBe(0);
  });

  // ------------------------------------------------------------ 발화 캐시
  it('발화 캐시는 덮어쓰고, 만료되면 없는 것으로 본다', async () => {
    await intents.put('h1', { intent: 'hotel' }, 10);
    await intents.put('h1', { intent: 'flight' }, 10);
    expect(await intents.get('h1')).toEqual({ intent: 'flight' });
    await intents.put('h2', { intent: 'x' }, -1);
    expect(await intents.get('h2')).toBeNull();
  });

  // ------------------------------------------------------------ 지역
  it('지역 upsert 는 같은 (slug, kind) 면 같은 행이고, 별칭은 먼저 등록된 쪽이 이긴다', async () => {
    const a = await places.upsert(draft({}));
    const b = await places.upsert(draft({ canonicalName: '오사카시' }));
    expect(b?.id).toBe(a?.id);
    expect(b?.canonicalName).toBe('오사카시');

    const tokyo = await places.upsert(draft({ canonicalName: '도쿄', slug: 'tokyo', iata: 'NRT' }));
    await aliases.link('osaka', a!.id);
    await aliases.link('osaka', tokyo!.id);
    expect(await aliases.placeIdOf('osaka')).toBe(a!.id);
    expect(await aliases.placeIdOf('없음')).toBeNull();
  });

  it('하위 지역은 rank 순, rank 가 없으면 뒤로 간다. 이미 부모가 있으면 끌어올리지 않는다', async () => {
    const japan = await places.upsert(draft({ canonicalName: '일본', slug: 'japan', kind: 'country', iata: null }));
    const fukuoka = await places.upsert(draft({ canonicalName: '후쿠오카', slug: 'fukuoka', iata: 'FUK' }));
    const kyoto = await places.upsert(draft({ canonicalName: '교토', slug: 'kyoto', iata: null }));
    const sapporo = await places.upsert(draft({ canonicalName: '삿포로', slug: 'sapporo', iata: 'CTS' }));

    await places.attachCity(fukuoka!.id, japan!.id, 2, '텐진');
    await places.attachCity(kyoto!.id, japan!.id, 1, '기온');
    await places.attachCity(sapporo!.id, japan!.id, 0, null);
    await places.updateCityMeta(sapporo!.id, null as unknown as number, null);

    const children = await places.childrenOf(japan!.id, 'city');
    expect(children.map((p) => p.slug)).toEqual(['kyoto', 'fukuoka', 'sapporo']);

    const area = await places.upsert(draft({ canonicalName: '도톤보리', slug: 'dotonbori', kind: 'area', iata: null }));
    const osaka = await places.upsert(draft({}));
    await places.attachCity(area!.id, osaka!.id, 0, null);
    await places.attachCity(area!.id, japan!.id, 0, null); // 이미 부모가 있다 — 무시돼야 한다
    expect((await places.findById(area!.id))?.parentId).toBe(osaka!.id);

    expect(await places.countCities()).toBeGreaterThanOrEqual(5);
  });

  // ------------------------------------------------------------ 검색 결과(락)
  const meta: SearchMeta = { kind: 'hotel', placeName: '오사카', placeSlug: 'osaka' };

  it('선점은 먼저 꽂은 쪽만 true, 두 번째는 false', async () => {
    const osaka = await places.upsert(draft({}));
    const input = { cacheKey: 'hotel:1', kind: 'hotel' as const, placeId: osaka!.id, fromPlaceId: null, toPlaceId: null, tripType: null, meta };
    expect(await search.claim(input)).toBe(true);
    expect(await search.claim(input)).toBe(false);
  });

  it('⚠️ FK 위반은 "남이 먼저" (false) 가 아니라 실패 (null) 다', async () => {
    const input = { cacheKey: 'hotel:fk', kind: 'hotel' as const, placeId: 999_999, fromPlaceId: null, toPlaceId: null, tripType: null, meta };
    expect(await search.claim(input)).toBeNull();
  });

  it('완료 → 다시 읽기 → 본 updated_at 으로만 되찾을 수 있다 (낙관적 락)', async () => {
    await search.complete('hotel:1', [{ name: 'a' }, { name: 'b' }], 60, meta);
    const row = await search.get('hotel:1');
    expect(row).toMatchObject({ status: 'ready', items: [{ name: 'a' }, { name: 'b' }], meta });
    expect(row?.expiresAt).toBeGreaterThan(Date.now());

    expect(await search.reclaim('hotel:1', row!.updatedAt)).toBe(true);
    expect(await search.reclaim('hotel:1', row!.updatedAt)).toBe(false); // 이미 바뀌었다
    expect((await search.get('hotel:1'))?.status).toBe('pending');

    await search.fail('hotel:1', 'boom', -1);
    const failed = await search.get('hotel:1');
    expect(failed).toMatchObject({ status: 'failed', error: 'boom', items: [{ name: 'a' }, { name: 'b' }] });
    expect(await search.purgeExpired('hotel')).toBe(1);
    expect(await search.get('hotel:1')).toBeNull();
  });

  // ------------------------------------------------------------ 관광지
  it('관광지: 등록·중복·일괄·순서·노출·클릭·삭제', async () => {
    const osaka = await places.upsert(draft({}));
    const castle = await attractions.create({ cityId: osaka!.id, name: '오사카성', nameEn: 'Osaka Castle', area: '주오구', imageUrl: null, rank: 1 });
    expect(castle).toMatchObject({ name: '오사카성', rank: 1, source: 'manual' });
    expect(await attractions.create({ cityId: osaka!.id, name: '오사카성', nameEn: null, area: null, imageUrl: null, rank: 0 })).toBeNull();

    const inserted = await attractions.insertMany(osaka!.id, [
      { name: '오사카성', area: null, rank: 5 }, // 중복 — 건너뛴다
      { name: '도톤보리', area: '주오구', rank: 0 },
      { name: '유니버설', area: '고노하나구', rank: 0 },
    ]);
    expect(inserted).toBe(2);

    const list = await attractions.listByCity(osaka!.id);
    expect(list?.map((a) => a.name)).toEqual(['도톤보리', '유니버설', '오사카성']);
    expect((await attractions.listByCity(osaka!.id, 'ai'))?.length).toBe(2);

    const ids = list!.map((a) => a.id);
    expect(await attractions.reorder([...ids].reverse())).toBe(3);
    expect((await attractions.listByCity(osaka!.id))?.[0].name).toBe('오사카성');

    await attractions.registerImpressions([castle!.id, ids[0]]);
    const click = await attractions.registerClick(castle!.id);
    expect(click).toEqual({ attraction_name: '오사카성', city_name: '오사카', country_code: 'JP', clicks: 1 });
    expect(await attractions.registerClick(999_999)).toBeNull();

    // 하루 단위 기록(0005). 서울 날짜 기준이라 테스트도 서울 "오늘" 로 읽는다.
    const today = new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);
    const slice = (limit: number, offset = 0) => ({ limit, offset });
    const period = await attractions.periodStats(today, today, { cityId: osaka!.id }, slice(10));
    expect(period?.total).toBe(2);
    expect(period?.rows.map((s) => [s.name, s.city_name, Number(s.impressions), Number(s.clicks)])).toEqual([
      ['오사카성', '오사카', 1, 1],
      ['도톤보리', '오사카', 1, 0],
    ]);
    const second = await attractions.periodStats(today, today, {}, slice(1, 1));
    expect(second?.rows.map((s) => s.name)).toEqual(['도톤보리']);
    expect((await attractions.periodStats('2000-01-01', '2000-01-31', {}, slice(10)))?.total).toBe(0);

    // 같은 날 또 나가면 새 행이 아니라 같은 행이 오른다 (upsert).
    await attractions.registerImpressions([castle!.id]);
    expect(await attractions.dailyOf(castle!.id, today, today)).toEqual([{ day: today, impressions: 2, clicks: 1 }]);
    // 누적 카운터도 같이 오른다.
    expect(await attractions.findDetail(castle!.id)).toMatchObject({ impression_count: 2, click_count: 1, city_name: '오사카' });
    expect(await attractions.findDetail(999_999)).toBeUndefined();

    // 관리 목록 — 도시 이름 → rank 순, 페이지·필터.
    const page = await attractions.listAll({ cityId: osaka!.id }, slice(2));
    expect(page?.total).toBe(3);
    expect(page?.rows.map((r) => [r.name, r.city_name])).toEqual([['오사카성', '오사카'], ['유니버설', '오사카']]);
    expect((await attractions.listAll({ q: 'Osaka' }, slice(10)))?.rows.map((r) => r.name)).toEqual(['오사카성']);
    expect((await attractions.listAll({ source: 'ai' }, slice(10)))?.total).toBe(2);
    // LIKE 의 % 는 글자 그대로다 — 전부 걸리면 안 된다.
    expect((await attractions.listAll({ q: '%' }, slice(10)))?.total).toBe(0);

    // 나라 → 도시. 나라 코드로 거르고, 나라를 모르는 도시(null)는 따로 고른다.
    expect((await attractions.periodStats(today, today, { countryCode: 'JP' }, slice(10)))?.total).toBe(2);
    expect((await attractions.periodStats(today, today, { countryCode: 'VN' }, slice(10)))?.total).toBe(0);
    expect((await attractions.listAll({ countryCode: 'JP' }, slice(10)))?.total).toBe(3);
    expect((await attractions.listAll({ countryCode: null }, slice(10)))?.total).toBe(0);
    expect(page?.rows[0].country_code).toBe('JP');
    const countries = await attractions.countries();
    expect(countries?.map((c) => [c.country_code, Number(c.cities), Number(c.total), Number(c.ai)])).toEqual([
      ['JP', 1, 3, 2],
    ]);

    const cities = await attractions.cities({}, slice(10));
    expect(cities?.total).toBe(1);
    expect(cities?.rows.map((c) => [c.canonical_name, Number(c.total), Number(c.ai)])).toEqual([['오사카', 3, 2]]);
    expect((await attractions.cities({ q: '없는' }, slice(10)))?.total).toBe(0);
    expect((await attractions.cities({ countryCode: 'JP' }, slice(10)))?.total).toBe(1);
    expect((await attractions.cities({ countryCode: 'KR' }, slice(10)))?.total).toBe(0);

    const updated = await attractions.update(castle!.id, { area: null, image_url: 'https://cdn/a.jpg' });
    expect(updated).toMatchObject({ area: null, image_url: 'https://cdn/a.jpg', name_en: 'Osaka Castle' });
    expect(await attractions.update(999_999, { area: 'x' })).toBeNull();

    expect(await attractions.remove(castle!.id)).toEqual([{ id: castle!.id }]);
    expect(await attractions.remove(castle!.id)).toEqual([]);
    // 하루 단위 기록도 행을 따라 지워진다 (FK cascade).
    expect(await attractions.dailyOf(castle!.id, today, today)).toEqual([]);
  });
});
