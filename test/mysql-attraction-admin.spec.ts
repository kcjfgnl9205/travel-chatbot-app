import { join } from 'node:path';

import { createConnection } from 'mysql2/promise';
import request from 'supertest';

import { runMigrations } from '../src/migrate';
import { DbAttractionProvider } from '../src/modules/attraction/providers/db.provider';
import { MYSQL_POOL_DEFAULTS } from '../src/modules/database/mysql.service';
import { AttractionsRepository } from '../src/modules/database/repositories/attractions.repository';
import { ROUTER, TestApp, createApp, kakaoPayload } from './helpers';

/**
 * 관광지 관리 탭 셋을 **진짜 MySQL 과 HTTP 로** 끝까지 돌린다.
 *
 * 요점은 둘이다.
 *   1. `GET /order` 가 말하는 순서가 **카톡 카드에 실제로 나간 순서와 같다.**
 *   2. 카드가 나가고 눌리면 `GET /stats`·`GET /:id/daily` 에 **그날 값으로** 잡힌다.
 *
 * 고정 경로(cities·order·stats)가 `:id` 에 먹히지 않는지도 여기서 걸린다 — 먹히면 400 이다.
 *
 * MYSQL_TEST_HOST 가 있을 때만 돈다. ⚠️ 테스트 DB 를 통째로 비운다.
 */
const HOST = process.env.MYSQL_TEST_HOST;
const suite = HOST ? describe : describe.skip;

suite('관광지 관리 (MySQL·HTTP 통합)', () => {
  const database = `${process.env.MYSQL_TEST_DATABASE ?? 'gajago_test'}_attraction_admin`;
  const conn = () =>
    createConnection({
      host: HOST,
      port: Number(process.env.MYSQL_TEST_PORT ?? 3306),
      user: process.env.MYSQL_TEST_USER ?? 'root',
      password: process.env.MYSQL_TEST_PASSWORD ?? '',
      ...MYSQL_POOL_DEFAULTS,
    });
  const saved = { ...process.env };
  let ctx: TestApp;
  let sql: Awaited<ReturnType<typeof conn>>;

  const BASE = '/api/v1/admin/attractions';
  const auth = { 'X-Debug-Token': 'dbg-token' };
  const http = () => request(ctx.app.getHttpServer());
  const get = (path: string) => http().get(`${BASE}${path}`).set(auth);
  /** 서울 "오늘". 하루 단위 기록이 이 날짜로 쌓인다. */
  const today = () => new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);

  beforeAll(async () => {
    sql = await conn();
    await sql.query(`DROP DATABASE IF EXISTS \`${database}\``);
    await sql.query(`CREATE DATABASE \`${database}\``);
    await sql.query(`USE \`${database}\``);
    await runMigrations(sql, join(__dirname, '../db/mysql'), { log: () => undefined, warn: () => undefined });

    Object.assign(process.env, {
      MYSQL_HOST: HOST,
      MYSQL_PORT: process.env.MYSQL_TEST_PORT ?? '3306',
      MYSQL_USER: process.env.MYSQL_TEST_USER ?? 'root',
      MYSQL_PASSWORD: process.env.MYSQL_TEST_PASSWORD ?? '',
      MYSQL_DATABASE: database,
      DEBUG_TOKEN: 'dbg-token',
      // 카드 한 장 5줄 + 둘째 장 1줄. 일곱째는 안 나간다.
      RESULT_MAX_ITEMS: '6',
    });
    ctx = await createApp();
    // 테스트 앱은 가짜 provider 를 쓴다. 여기서는 카드 순서를 DB 로 확인해야 하므로
    // 진짜 provider 로 돌려놓는다.
    const real = new DbAttractionProvider(ctx.app.get(AttractionsRepository));
    ctx.attractionProvider.search = (query) => real.search(query);
  });

  afterAll(async () => {
    await ctx?.app.close();
    await sql?.end();
    process.env = saved;
  });

  const ids: Record<string, number> = {};

  it('① 등록 — API 로 여섯, http 사진이 박힌 옛 행 하나', async () => {
    const names = ['오사카성', '도톤보리', '유니버설', '우메다 공중정원', '신세카이', '구로몬 시장'];
    for (const [rank, name] of names.entries()) {
      const res = await http()
        .post(BASE)
        .set(auth)
        .send({ city: '오사카', name, rank, imageUrl: `https://cdn.test/${rank}.jpg` });
      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ name, rank, city: '오사카', impressions: 0, source: 'manual' });
      ids[name] = res.body.id;
    }
    // API 는 http 를 막는다. 막기 전에 들어간 행을 흉내 내 직접 넣는다.
    const cityId = (await get(`/${ids['오사카성']}`)).body.cityId;
    const [result]: any = await sql.query(
      "INSERT INTO attractions (city_id, name, image_url, `rank`, source) VALUES (?, '나카노시마', 'http://old.test/a.jpg', 9, 'ai')",
      [cityId],
    );
    ids['나카노시마'] = result.insertId;
  });

  it('① 목록 — 페이지·검색·출처 필터', async () => {
    const first = await get('?pageSize=4');
    expect(first.status).toBe(200);
    expect(first.body.pagination).toEqual({ page: 1, pageSize: 4, total: 7, totalPages: 2, hasNext: true });
    expect(first.body.items.map((i: any) => i.name)).toEqual(['오사카성', '도톤보리', '유니버설', '우메다 공중정원']);

    expect((await get('?q=시장')).body.items.map((i: any) => i.name)).toEqual(['구로몬 시장']);
    expect((await get('?source=ai')).body.items.map((i: any) => i.name)).toEqual(['나카노시마']);
    expect((await get('?city=오사카')).body.pagination.total).toBe(7);
    expect((await get('?source=nope')).status).toBe(400);
  });

  it('② 도시 고르기 — /cities 가 :id 에 먹히지 않는다', async () => {
    const res = await get('/cities');
    expect(res.status).toBe(200);
    expect(res.body.items).toEqual([
      expect.objectContaining({ name: '오사카', slug: 'osaka', total: 7, ai: 1 }),
    ]);
  });

  /**
   * 이 파일의 요점. 관리 화면이 보여주는 순서와 사용자가 받는 카드가 갈리면
   * 순서를 고쳐도 결과를 예측할 수 없다.
   */
  it('② 노출 순서 — 카톡 카드에 실제로 나간 것과 같다', async () => {
    const cityId = (await get('/cities')).body.items[0].id;
    const order = await get(`/order?cityId=${cityId}`);
    expect(order.status).toBe(200);
    expect(order.body).toMatchObject({ cardLimit: 6, pageSize: 5, total: 7, shownCount: 6 });

    const reply = await http().post(ROUTER).send(kakaoPayload('오사카 관광지 추천해줘')).expect(201);
    const card = reply.body.template.outputs.find((o: any) => o.listCard).listCard;
    const firstCard = order.body.items.filter((i: any) => i.cardPage === 1).map((i: any) => i.name);
    expect(card.items.map((i: any) => i.title)).toEqual(firstCard);

    const last = order.body.items.at(-1);
    expect(last).toMatchObject({ name: '나카노시마', shown: false, position: null, cardPage: null, imageShown: false });
    expect(order.body.items.find((i: any) => i.name === '구로몬 시장')).toMatchObject({
      shown: true,
      position: 6,
      cardPage: 2,
    });
  });

  it('② 순서를 바꾸면 /order 가 바로 따라온다', async () => {
    const cityId = (await get('/cities')).body.items[0].id;
    const before = (await get(`/order?cityId=${cityId}`)).body.items.map((i: any) => i.id);
    const wanted = [before[1], before[0], ...before.slice(2)];
    expect((await http().post(`${BASE}/reorder`).set(auth).send({ ids: wanted })).status).toBe(201);
    const after = (await get(`/order?cityId=${cityId}`)).body.items.map((i: any) => i.id);
    expect(after).toEqual(wanted);
  });

  it('③ 카드가 나가고 눌리면 그날 기간 통계에 잡힌다', async () => {
    // 위 테스트에서 첫 카드 다섯 곳이 한 번 나갔다. 하나를 두 번 누른다.
    const castle = ids['오사카성'];
    expect((await http().get(`/a/${castle}`)).status).toBe(302);
    expect((await http().get(`/a/${castle}`)).status).toBe(302);

    const day = today();
    const stats = await get(`/stats?from=${day}&to=${day}`);
    expect(stats.status).toBe(200);
    expect(stats.body).toMatchObject({ from: day, to: day, city: null });
    expect(stats.body.items[0]).toMatchObject({ id: castle, city: '오사카', impressions: 1, clicks: 2, ctr: 200 });
    // 첫 카드 다섯 곳만 나갔다 — 둘째 장(구로몬 시장)·안 나가는 곳은 없다.
    expect(stats.body.pagination.total).toBe(5);

    // 지난 기간은 비어 있다. 하루 단위 기록은 적용한 날부터 쌓인다.
    expect((await get('/stats?from=2026-01-01&to=2026-01-07')).body.items).toEqual([]);
  });

  it('③ 한 곳의 날짜별 값과 상세의 누적값', async () => {
    const castle = ids['오사카성'];
    const day = today();
    const daily = await get(`/${castle}/daily?from=${day}&to=${day}`);
    expect(daily.status).toBe(200);
    expect(daily.body.days).toEqual([{ day, impressions: 1, clicks: 2, ctr: 200 }]);

    const detail = await get(`/${castle}`);
    expect(detail.body).toMatchObject({ id: castle, city: '오사카', impressions: 1, clicks: 2 });
    expect(detail.body.lastClickedAt).toEqual(expect.any(String));

    expect((await get('/999999')).status).toBe(404);
    expect((await get('/999999/daily')).status).toBe(404);
  });

  it('삭제하면 하루 단위 기록도 따라 지워진다', async () => {
    const castle = ids['오사카성'];
    expect((await http().delete(`${BASE}/${castle}`).set(auth)).status).toBe(200);
    const [rows]: any = await sql.query('SELECT COUNT(*) AS n FROM attraction_daily WHERE attraction_id = ?', [castle]);
    expect(rows[0].n).toBe(0);
  });
});
