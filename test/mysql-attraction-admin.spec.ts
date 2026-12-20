import { createServer, Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { join } from 'node:path';

import { createConnection } from 'mysql2/promise';
import request from 'supertest';

import { runMigrations } from '../src/migrate';
import { sha256Hex, signV4 } from '../src/common/storage/sigv4';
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

  /**
   * 가짜 R2. 받은 요청의 서명을 **받은 그대로** 다시 계산해 맞춰 본다 — 서명한 헤더·본문과
   * 실제로 보낸 것이 갈리면(포트가 붙은 host, 본문 해시) 진짜 R2 도 403 을 준다.
   */
  const stored: { path: string; contentType: string; cacheControl: string; body: Buffer }[] = [];
  let r2: Server;
  const R2_KEY = { accessKeyId: 'test-akid', secretAccessKey: 'test-secret', region: 'auto', service: 's3' };

  const BASE = '/api/v1/admin/attractions';
  const auth = { 'X-Debug-Token': 'dbg-token' };
  const http = () => request(ctx.app.getHttpServer());
  const get = (path: string) => http().get(`${BASE}${path}`).set(auth);
  /** 서울 "오늘". 하루 단위 기록이 이 날짜로 쌓인다. */
  const today = () => new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);

  beforeAll(async () => {
    r2 = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', (c: Buffer) => chunks.push(c));
      req.on('end', () => {
        const body = Buffer.concat(chunks);
        const amz = String(req.headers['x-amz-date']);
        const at = new Date(
          `${amz.slice(0, 4)}-${amz.slice(4, 6)}-${amz.slice(6, 8)}T${amz.slice(9, 11)}:${amz.slice(11, 13)}:${amz.slice(13, 15)}Z`,
        );
        const expected = signV4(
          {
            method: req.method!,
            url: new URL(`http://${req.headers.host}${req.url}`),
            headers: {
              'content-type': String(req.headers['content-type']),
              'cache-control': String(req.headers['cache-control']),
            },
            payloadHash: sha256Hex(body),
          },
          R2_KEY,
          at,
        );
        if (req.method !== 'PUT' || req.headers.authorization !== expected.authorization) {
          res.writeHead(403).end('<Error><Code>SignatureDoesNotMatch</Code></Error>');
          return;
        }
        stored.push({
          path: req.url!,
          contentType: String(req.headers['content-type']),
          cacheControl: String(req.headers['cache-control']),
          body,
        });
        res.writeHead(200).end();
      });
    });
    await new Promise<void>((resolve) => r2.listen(0, '127.0.0.1', resolve));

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
      R2_ACCOUNT_ID: 'acct',
      R2_ACCESS_KEY_ID: R2_KEY.accessKeyId,
      R2_SECRET_ACCESS_KEY: R2_KEY.secretAccessKey,
      R2_BUCKET: 'travel-images',
      R2_PUBLIC_BASE_URL: 'https://img.test/',
      R2_ENDPOINT: `http://127.0.0.1:${(r2.address() as AddressInfo).port}`,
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
    await new Promise((resolve) => r2?.close(resolve));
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

  it('나라 → 도시 — /countries 에서 고른 code 로 도시·목록·통계를 좁힌다', async () => {
    const countries = await get('/countries');
    expect(countries.status).toBe(200);
    expect(countries.body.items).toEqual([{ code: 'JP', name: '일본', cities: 1, total: 7, ai: 1 }]);

    expect((await get('/cities?country=JP')).body.items.map((c: any) => c.name)).toEqual(['오사카']);
    expect((await get('/cities?country=베트남')).body.items).toEqual([]);
    expect((await get('/cities?country=none')).body.items).toEqual([]);
    expect((await get('/cities?country=어딘가')).status).toBe(400);

    const listed = await get('?country=일본&pageSize=2');
    expect(listed.body.pagination).toMatchObject({ total: 7, pageSize: 2, totalPages: 4 });
    expect(listed.body.items[0]).toMatchObject({ countryCode: 'JP', country: '일본' });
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
    expect((await get(`/stats?from=${day}&to=${day}&country=JP`)).body.pagination.total).toBe(5);
    expect((await get(`/stats?from=${day}&to=${day}&country=KR`)).body.items).toEqual([]);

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

  it('사진 파일 업로드 — R2 에 서명해 올리고 그 주소가 카드 사진이 된다', async () => {
    const id = ids['도톤보리'];
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 7)]);

    const res = await http()
      .post(`${BASE}/${id}/image`)
      .set(auth)
      .attach('file', png, { filename: '아무이름.jpg', contentType: 'image/jpeg' });

    expect(res.status).toBe(201);
    expect(stored).toHaveLength(1);
    // 이름·브라우저 타입(jpg)이 아니라 내용(png)으로 저장한다.
    expect(stored[0].path).toMatch(new RegExp(`^/travel-images/attraction/${id}/[0-9a-f-]{36}\\.png$`));
    expect(stored[0].contentType).toBe('image/png');
    expect(stored[0].cacheControl).toContain('immutable');
    expect(stored[0].body.equals(png)).toBe(true);

    const url = `https://img.test${stored[0].path.replace('/travel-images', '')}`;
    expect(res.body).toMatchObject({ id, imageUrl: url, imageSource: null, city: '오사카' });
    expect((await get(`/${id}`)).body.imageUrl).toBe(url);
  });

  it('사진 업로드가 막히는 경우 — 그림 아님 400, 5MB 넘음 413, 없는 관광지 404, 토큰 없음 401', async () => {
    const before = stored.length;
    const id = ids['도톤보리'];
    const post = (path: string) => http().post(`${BASE}${path}`).set(auth);

    expect((await post(`/${id}/image`).attach('file', Buffer.from('<html>'), 'a.jpg')).status).toBe(400);
    expect((await post(`/${id}/image`).attach('file', Buffer.alloc(5 * 1024 * 1024 + 1, 0xff), 'a.jpg')).status).toBe(413);
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
    expect((await post('/999999/image').attach('file', jpeg, 'a.jpg')).status).toBe(404);
    expect((await http().post(`${BASE}/${id}/image`).attach('file', jpeg, 'a.jpg')).status).toBe(401);
    expect(stored.length).toBe(before);
  });

  it('도시 관리 — 나라를 고치면 관광지의 나라 목록이 바로 따라온다', async () => {
    const places = await http().get('/api/v1/admin/places?q=오사카').set(auth);
    expect(places.status).toBe(200);
    const osaka = places.body.items.find((p: any) => p.slug === 'osaka');
    expect(osaka).toMatchObject({ country: '일본', inDictionary: true, attractions: 7 });

    const patched = await http().patch(`/api/v1/admin/places/${osaka.id}`).set(auth).send({ countryCode: '베트남' });
    expect(patched.status).toBe(200);
    expect(patched.body).toMatchObject({ countryCode: 'VN', country: '베트남' });
    expect((await get('/countries')).body.items.map((c: any) => c.code)).toEqual(['VN']);

    expect((await http().patch(`/api/v1/admin/places/${osaka.id}`).set(auth).send({ countryCode: 'XX' })).status).toBe(400);
    // 되돌려 둔다 — 나머지 테스트는 일본 기준이다.
    await http().patch(`/api/v1/admin/places/${osaka.id}`).set(auth).send({ countryCode: 'JP' });
  });

  it('삭제하면 하루 단위 기록도 따라 지워진다', async () => {
    const castle = ids['오사카성'];
    expect((await http().delete(`${BASE}/${castle}`).set(auth)).status).toBe(200);
    const [rows]: any = await sql.query('SELECT COUNT(*) AS n FROM attraction_daily WHERE attraction_id = ?', [castle]);
    expect(rows[0].n).toBe(0);
  });
});
