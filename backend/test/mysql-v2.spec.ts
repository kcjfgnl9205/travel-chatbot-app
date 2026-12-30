import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { createConnection } from 'mysql2/promise';
import request from 'supertest';

import { runMigrations, splitStatements } from '../src/migrate';
import { V2PlacesAdminController } from '../src/modules/v2/admin/places-admin.controller';
import { V2FillRepository } from '../src/modules/v2/db/fill.repository';
import { V2PlacesRepository } from '../src/modules/v2/db/places.repository';
import { MYSQL_POOL_DEFAULTS } from '../src/modules/database/mysql.service';
import { addDays, addMonths, monthLabel, monthOf, resolveDate, resolveMonth, seoulToday } from '../src/modules/v2/recommend/dates';
import { ResponsesRequest } from '../src/modules/openai/openai.service';
import { TestApp, createApp, kakaoPayload } from './helpers';

/**
 * v2 를 **진짜 MySQL 과 HTTP 로** 끝까지 돌린다.
 *
 *   관리 API 로 지역·장소·태그·시설·예약 링크 등록 → 태그 생성·임베딩
 *   → 카카오 v2 발화 → listCard → `/v2/r/{clickId}` 302 와 클릭 수
 *   → "거기 근처" (직전 추천 장소 기준) → 항공권 링크 → 대화 기록
 *
 * MYSQL_TEST_HOST 가 있을 때만 돈다. ⚠️ 테스트 DB 를 통째로 비운다.
 */
const HOST = process.env.MYSQL_TEST_HOST;
const suite = HOST ? describe : describe.skip;

/** 분석기에 들어간 이번 발화. promptOf 가 마지막 줄 `사용자 발화: …` 로 넣는다 (위 줄은 이전 대화다). */
const utteranceIn = (req: ResponsesRequest): string => req.input.split('\n').pop()!.replace('사용자 발화: ', '');

const parsed = (over: Record<string, unknown>) => ({
  intent: 'PLACE_RECOMMEND',
  rewrittenQuery: '',
  country: '대한민국',
  region: null,
  categories: [],
  companion: null,
  requiredFacilities: [],
  explicitTags: [],
  inferredTags: [],
  nights: null,
  days: null,
  startDate: { year: null, month: null, day: null },
  adults: null,
  referencePlaceIds: [],
  flight: null,
  missing: [],
  ...over,
});

suite('v2 추천 (MySQL·HTTP 통합)', () => {
  const database = `${process.env.MYSQL_TEST_DATABASE ?? 'gajago_test'}_v2`;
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

  const auth = { 'X-Debug-Token': 'dbg-token' };
  const http = () => request(ctx.app.getHttpServer());
  const admin = {
    get: (path: string) => http().get(`/api/v2/admin${path}`).set(auth),
    post: (path: string, body?: unknown) => http().post(`/api/v2/admin${path}`).set(auth).send(body as object),
    patch: (path: string, body: unknown) => http().patch(`/api/v2/admin${path}`).set(auth).send(body as object),
    put: (path: string, body: unknown) => http().put(`/api/v2/admin${path}`).set(auth).send(body as object),
    del: (path: string) => http().delete(`/api/v2/admin${path}`).set(auth),
  };
  const kakao = (utterance: string, userKey = 'v2-user') =>
    http().post('/api/v2/kakao/router').send(kakaoPayload(`@가자고 ${utterance}`, { userKey }));
  const clickIdOf = (url: string) => url.split('/v2/r/')[1];

  const ids: Record<string, number> = {};
  let tagId: Record<string, number> = {};
  let facilityId: Record<string, number> = {};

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
      FLIGHT_INGEST_TOKEN: 'ingest-token',
    });
    ctx = await createApp();
  });

  afterAll(async () => {
    await ctx?.app.close();
    await sql?.end();
    process.env = saved;
  });

  it('① 기준 목록 — 기본 데이터가 있고, 지역을 등록한다', async () => {
    const tags = await admin.get('/tags?pageSize=100');
    expect(tags.status).toBe(200);
    expect(tags.body.pagination.total).toBe(55);
    tagId = Object.fromEntries(tags.body.items.map((t: any) => [t.name, t.id]));
    const facilities = await admin.get('/facilities?pageSize=100');
    facilityId = Object.fromEntries(facilities.body.items.map((f: any) => [f.name, f.id]));

    // 지역은 0018 시드가 깐다 — 대한민국 > 강원 > 강릉 > 안목.
    const find = async (name: string) => {
      const res = await admin.get(`/regions?q=${encodeURIComponent(name)}&pageSize=100`);
      return res.body.items.find((r: any) => r.name === name);
    };
    const kr = await find('대한민국');
    const gw = await find('강원');
    const gn = await find('강릉');
    const anmok = await find('안목');
    expect(kr).toMatchObject({ level: 'COUNTRY', parentId: null, countryCode: 'KR', timezone: 'Asia/Seoul' });
    expect(gw).toMatchObject({ level: 'STATE', parentId: kr.id });
    expect(gn).toMatchObject({ level: 'CITY', parentId: gw.id, aliases: ['강릉시', 'gangneung'] });
    expect(anmok).toMatchObject({ level: 'DISTRICT', parentId: gn.id });
    ids.kr = kr.id;
    ids.gangneung = gn.id;
    ids.anmok = anmok.id;
    // 항공 도시도 지역에 이어 둔다 (비어 있을 때만).
    const [linked]: any = await sql.query(
      "SELECT c.code, r.name FROM v2_flight_cities c JOIN v2_regions r ON r.id = c.region_id WHERE c.code IN ('PUS', 'OSA') ORDER BY c.code",
    );
    expect(linked).toEqual([{ code: 'OSA', name: '오사카' }, { code: 'PUS', name: '부산' }]);

    // 관리 화면에서 새로 넣는 것도 된다.
    const extra = await admin.post('/regions', { parentId: gn.id, level: 'DISTRICT', name: '사천진', aliases: ['사천진해변'], countryCode: 'KR' });
    expect(extra.status).toBe(201);
    expect(extra.body).toMatchObject({ name: '사천진', aliases: ['사천진해변'], level: 'DISTRICT' });

    // 같은 이름 태그는 종류가 달라도 막는다 (LLM 에는 이름만 보낸다).
    expect((await admin.post('/tags', { type: 'THEME', name: '연인' })).status).toBe(409);
    // 없는 상위 지역은 FK 로 400.
    expect((await admin.post('/regions', { parentId: 99999, level: 'CITY', name: 'x', countryCode: 'KR' })).status).toBe(400);
  });

  it('② 장소 등록 — 숙소·카페 셋, 상세·태그·시설·예약 링크', async () => {
    const hotel = await admin.post('/places', {
      regionId: ids.gangneung, category: 'STAY', name: '파도호텔', lat: 37.7951, lng: 128.9183,
      description: '강릉 바다 앞 호텔. 오션뷰 객실', popularity: 0.6, verifyStatus: 'VERIFIED',
    });
    expect(hotel.status).toBe(201);
    expect(hotel.body.place).toMatchObject({ name: '파도호텔', regionName: '강릉', verifyStatus: 'VERIFIED', isActive: true });
    expect(hotel.body.place.verifiedAt).not.toBeNull();
    expect(hotel.body).toMatchObject({ stay: null, hours: [], tags: [], embedding: null, roomCount: 0 });
    ids.hotel = hotel.body.place.id;

    // 숙소 상세는 STAY 에만, 관광지 상세는 STAY 에 못 단다.
    const stay = await admin.put(`/places/${ids.hotel}/stay`, { stayType: 'HOTEL', starRating: 4, checkinTime: '15:00' });
    expect(stay.status).toBe(200);
    expect(stay.body).toEqual({ stayType: 'HOTEL', starRating: 4, checkinTime: '15:00', checkoutTime: null, minPrice: null });
    expect((await admin.put(`/places/${ids.hotel}/attraction`, { attractionType: 'NATURE' })).status).toBe(400);

    const link = await admin.post('/place-links', {
      placeId: ids.hotel, merchant: 'trip', url: 'https://kr.trip.com/hotels/detail/?hotelId=777',
    });
    expect(link.status).toBe(201);

    const cafes: [string, string, number, number][] = [
      ['안목바다카페', '안목 해변 앞 오션뷰 카페', 37.7720, 128.9480],
      ['솔숲카페', '소나무 숲 속 조용한 카페', 37.7800, 128.9300],
      ['경포로스터리', '경포호 근처 로스터리 카페', 37.7950, 128.9100],
    ];
    for (const [name, description, lat, lng] of cafes) {
      const res = await admin.post('/places', {
        regionId: ids.anmok, category: 'CAFE', name, description, lat, lng, popularity: 0.5,
      });
      expect(res.status).toBe(201);
      expect(res.body.place.verifyStatus).toBe('AUTO');
      ids[name] = res.body.place.id;
    }

    const tagged = await admin.put(`/places/${ids['안목바다카페']}/tags`, {
      tags: [{ tagId: tagId['오션뷰'], score: 0.95 }, { tagId: tagId['연인'], score: 0.8 }],
    });
    expect(tagged.status).toBe(200);
    expect(tagged.body.tags.map((t: any) => [t.name, t.score, t.source])).toEqual([
      ['오션뷰', 0.95, 'MANUAL'],
      ['연인', 0.8, 'MANUAL'],
    ]);
    expect((await admin.put(`/places/${ids['솔숲카페']}/tags`, { tags: [{ tagId: tagId['오션뷰'], score: 0.2 }] })).status).toBe(400);

    const fac = await admin.put(`/places/${ids['경포로스터리']}/facilities`, {
      facilities: [{ facilityId: facilityId['주차'], status: 'NO' }],
    });
    expect(fac.body.facilities).toEqual([expect.objectContaining({ name: '주차', status: 'NO', source: 'MANUAL' })]);

    const hours = await admin.put(`/places/${ids['솔숲카페']}/hours`, {
      hours: [{ dayOfWeek: 0, open: null, close: null }, { dayOfWeek: 1, open: '10:00', close: '21:00' }],
    });
    expect(hours.body.hours).toEqual([
      { dayOfWeek: 0, open: null, close: null },
      { dayOfWeek: 1, open: '10:00', close: '21:00' },
    ]);

    const list = await admin.get(`/places?category=CAFE&sort=name`);
    expect(list.body.items[0]).toMatchObject({ regionName: '안목', categoryName: '카페' });
    expect((await admin.get('/tags?type=MOOD')).body.items[0].typeName).toBe('분위기');
    const korea = await admin.get('/places?category=CAFE&sort=name&countryCode=KR');
    expect(korea.body.items).toEqual(list.body.items);
    expect(korea.body.pagination.total).toBe(3);
    expect((await admin.get('/places?category=CAFE&countryCode=JP')).body.pagination.total).toBe(0);
    expect(list.body.items.map((p: any) => p.name)).toEqual(['경포로스터리', '솔숲카페', '안목바다카페']);
    expect((await admin.get('/places?q=안목')).body.items.map((p: any) => p.name)).toEqual(['안목바다카페']);
  });

  it('②-1 관리 화면이 쓰는 고치기 — 빈 값으로 지우기, 딸린 것이 있으면 상세를 못 지운다', async () => {
    const made = await admin.post('/places', {
      regionId: ids.gangneung, category: 'STAY', name: '임시펜션', lat: 37.8, lng: 128.9,
      priceLevel: 2, stayMinutes: 30, indoor: true, details: { area: '사천', parking: 'free' },
    });
    expect(made.status).toBe(201);
    const id = made.body.place.id;
    const cleared = await admin.patch(`/places/${id}`, { priceLevel: null, stayMinutes: null, indoor: null, details: null });
    expect(cleared.body.place).toMatchObject({ priceLevel: null, stayMinutes: null, indoor: null, details: null });

    await admin.put(`/places/${id}/stay`, { stayType: 'PENSION' });
    const room = await admin.post('/room-types', { placeId: id, name: '온돌', maxGuests: 4, basePrice: 90000 });
    expect(room.status).toBe(201);
    const emptied = await admin.patch(`/room-types/${room.body.id}`, { maxGuests: null, basePrice: null });
    expect(emptied.body).toMatchObject({ maxGuests: null, basePrice: null });
    const rooms = await admin.get(`/room-types?placeId=${id}&sort=id&pageSize=100`);
    expect(rooms.body.items.map((r: any) => r.name)).toEqual(['온돌']);

    expect((await admin.del(`/places/${id}/stay`)).status).toBe(409);
    expect((await admin.del(`/room-types/${room.body.id}`)).status).toBe(200);
    expect((await admin.del(`/places/${id}/stay`)).status).toBe(200);
    expect((await admin.get(`/places/${id}`)).body.stay).toBeNull();
    expect((await admin.del(`/places/${id}`)).status).toBe(200);
  });

  it('③ 태그 생성은 MANUAL 을 지키고, 임베딩을 만든다 · 빠진 임베딩 채우기', async () => {
    ctx.openai.handlers.v2_place_tags = () => ({
      tags: [
        { name: '조용한', score: 0.9 },
        { name: '오션뷰', score: 0.4 },
        { name: '없는태그', score: 1 },
        { name: '힐링', score: 0.2 },
      ],
    });
    const gen = await admin.post(`/places/${ids['안목바다카페']}/tags/generate`);
    expect(gen.status).toBe(200);
    expect(gen.body.tags.map((t: any) => [t.name, t.score, t.source])).toEqual([
      ['오션뷰', 0.95, 'MANUAL'],
      ['조용한', 0.9, 'LLM'],
      ['연인', 0.8, 'MANUAL'],
    ]);
    expect(gen.body.embedding).toMatchObject({ model: 'fake-embedding', stale: false });
    expect(gen.body.embedding.sourceTxt).toContain('안목 카페 안목바다카페.');

    const fill = await admin.post('/places/embeddings/fill?limit=10');
    expect(fill.status).toBe(200);
    expect(fill.body).toMatchObject({ failed: [], remaining: 0 });
    expect(fill.body.done.sort()).toEqual([ids.hotel, ids['솔숲카페'], ids['경포로스터리']].sort());

    // 설명을 고치면 임베딩이 낡았다고 알려준다.
    await new Promise((r) => setTimeout(r, 20));
    const edited = await admin.patch(`/places/${ids['솔숲카페']}`, { description: '소나무 숲 속 조용한 카페. 주차 가능' });
    expect(edited.body.embedding.stale).toBe(true);
  });

  it('③-2 썸네일 — 빈 칸만 채우고, 임베딩을 낡게 만들지 않고, 사진을 바꾸면 출처를 비운다', async () => {
    const repo = ctx.app.get(V2PlacesRepository);
    const id = ids['안목바다카페'];
    const blank = await repo.blankImages({ categories: ['CAFE'], limit: 10, regionId: ids.anmok, afterId: id - 1, ids: [id] });
    expect(blank).toEqual([expect.objectContaining({ id, name: '안목바다카페', name_en: null })]);

    await new Promise((r) => setTimeout(r, 20));
    expect(await repo.setBlankImage(id, 'https://img.test/a.jpg', 'https://ko.wikipedia.org/wiki/a')).toBe(true);
    expect(await repo.setBlankImage(id, 'https://img.test/b.jpg', 'https://ko.wikipedia.org/wiki/b')).toBe(false);
    const credits = await http().get('/v2/photo-credits');
    expect(credits.status).toBe(200);
    expect(credits.type).toBe('text/html');
    expect(credits.text).toContain('안목바다카페 <small>안목</small>');
    expect(credits.text).toContain('href="https://ko.wikipedia.org/wiki/a"');
    expect((await http().get('/v2/photo-credits?page=2')).text).toContain('표시할 사진이 없습니다');
    const seen = await admin.get(`/places/${id}`);
    expect(seen.body.place).toMatchObject({ imageUrl: 'https://img.test/a.jpg', imageSource: 'https://ko.wikipedia.org/wiki/a' });
    expect(seen.body.embedding.stale).toBe(false);

    const other = ids['솔숲카페'];
    await repo.setBlankImage(other, 'https://img.test/c.jpg', 'https://ko.wikipedia.org/wiki/c');
    const patched = await admin.patch(`/places/${other}`, { imageUrl: 'https://img.test/mine.jpg' });
    expect(patched.body.place).toMatchObject({ imageUrl: 'https://img.test/mine.jpg', imageSource: null });

    // 관리 화면 폼은 안 고친 출처까지 같이 보낸다. 예전 출처가 새 사진에 남으면 안 된다.
    await admin.patch(`/places/${other}`, { imageUrl: 'https://img.test/c.jpg', imageSource: 'https://ko.wikipedia.org/wiki/c' });
    const form = await admin.patch(`/places/${other}`, {
      name: '솔숲카페', imageUrl: 'https://img.test/new.jpg', imageSource: 'https://ko.wikipedia.org/wiki/c',
    });
    expect(form.body.place).toMatchObject({ imageUrl: 'https://img.test/new.jpg', imageSource: null });

    // 있는 곳·없는 곳만 모아 본다.
    const names = async (has: string) =>
      (await admin.get(`/places?category=CAFE&sort=name&hasImage=${has}`)).body.items.map((p: any) => p.name);
    expect(await names('true')).toEqual(['솔숲카페', '안목바다카페']);
    expect(await names('false')).toEqual(['경포로스터리']);
    expect((await admin.get('/places?hasImage=x')).status).toBe(400);

    // 파일 올리기·빼기. 임베딩을 낡게 만들지 않는다.
    const storage = ctx.app.get(V2PlacesAdminController)['storage'];
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
    const send = (target: number, body: Buffer) =>
      http().post(`/api/v2/admin/places/${target}/image`).set(auth).attach('file', body, 'a.png');
    expect((await send(id, png)).status).toBe(503); // R2 설정이 없다
    jest.spyOn(storage, 'enabled', 'get').mockReturnValue(true);
    const put = jest.spyOn(storage, 'put').mockImplementation(async (key) => `https://img.test/${key}`);
    expect((await send(id, Buffer.from('not an image'))).status).toBe(400);
    expect((await send(999999, png)).status).toBe(404);
    expect(put).not.toHaveBeenCalled();
    const uploaded = await send(id, png);
    expect(uploaded.status).toBe(200);
    expect(uploaded.body.place.imageUrl).toMatch(new RegExp(`^https://img.test/v2-place/${id}/.+\\.png$`));
    expect(uploaded.body.place.imageSource).toBeNull();
    expect(uploaded.body.embedding.stale).toBe(false);
    expect((await admin.del(`/places/${id}/image`)).body.place.imageUrl).toBeNull();
    await repo.setBlankImage(id, 'https://img.test/a.jpg', 'https://ko.wikipedia.org/wiki/a');
    expect((await admin.post(`/places/${id}/image/find`)).status).toBe(400); // 카페는 위키미디어에서 안 찾는다

    expect((await admin.post('/places/images/fill?regionId=abc')).status).toBe(400);
    const empty = await admin.post('/places/images/fill?limit=5'); // 관광지·바다가 아직 없다
    expect(empty.body).toEqual({ filled: 0, missing: [], nextAfterId: null });
  });

  it('③-3 받은 맛집 한 줄 — 가격대·대표메뉴가 들어가고 관광지 상세는 없다', async () => {
    const id = await ctx.app.get(V2FillRepository).insertPlace(
      {
        regionId: ids.gangneung, category: 'RESTAURANT', name: '초당순두부', nameLocal: null, nameEn: null, description: '순두부 집',
        address: null, lat: 37.79, lng: 128.91, stayMinutes: 60, indoor: true, priceLevel: 1, popularity: 1,
        details: { menu: ['순두부백반'] }, source: 'kakao', sourceId: 'food-1',
      },
      null,
    );
    const seen = await admin.get(`/places/${id}`);
    expect(seen.body).toMatchObject({ attraction: null, place: { priceLevel: 1, popularity: 1, indoor: true, details: { menu: ['순두부백반'] } } });
    expect((await admin.del(`/places/${id}`)).status).toBe(200);
  });

  it('③-4 인기 순위 다시 매기기 — 동네 것까지 한 줄로 세우고 그 값이 DB 에 남는다', async () => {
    const order = [ids['경포로스터리'], ids['솔숲카페'], ids['안목바다카페']];
    ctx.openai.handlers.v2_place_rank = () => ({ order: order.map(String) });

    // 동네(안목)에 있는 카페를 시·군(강릉)으로 물어도 다 잡힌다 — 인기도 축은 시·군 하나다.
    const dry = await admin.post('/places/popularity/rerank?dryRun=true', {
      regionId: ids.gangneung,
      categories: ['CAFE'],
    });
    expect(dry.status).toBe(200);
    expect(dry.body).toMatchObject({ regionId: ids.gangneung, total: 3, ordered: 3, dryRun: true });
    expect(dry.body.places.map((p: any) => [p.name, p.popularity])).toEqual([
      ['경포로스터리', 1],
      ['솔숲카페', 0.67],
      ['안목바다카페', 0.33],
    ]);
    expect((await admin.get(`/places/${ids['경포로스터리']}`)).body.place.popularity).toBe(0.5);

    const saved = await admin.post('/places/popularity/rerank', { regionId: ids.anmok, categories: ['CAFE'] });
    expect(saved.body).toMatchObject({ regionId: ids.gangneung, dryRun: false }); // 동네를 줘도 시·군으로 올라간다
    const seen = await admin.get(`/places/${ids['경포로스터리']}`);
    expect(seen.body.place.popularity).toBe(1);
    expect(seen.body.embedding?.stale ?? false).toBe(false); // 인기도는 임베딩 문장에 없다

    // 뒤 테스트가 보는 순서를 건드리지 않게 되돌린다.
    await ctx.app.get(V2PlacesRepository).setPopularities(order.map((id) => ({ id, popularity: 0.5 })));
    expect((await admin.get(`/places/${ids['솔숲카페']}`)).body.place.popularity).toBe(0.5);
  });

  let firstClick = '';

  it('④ 카카오 v2 — 분석 → 후보 → 점수 → listCard, 링크는 /v2/r', async () => {
    ctx.openai.handlers.v2_query = (req) => {
      const text = utteranceIn(req);
      if (text.includes('거기 근처')) {
        return parsed({
          rewrittenQuery: '안목바다카페 근처 카페', categories: ['CAFE'], referencePlaceIds: [ids['안목바다카페']],
        });
      }
      if (text.includes('호텔')) {
        return parsed({
          rewrittenQuery: '강릉 오션뷰 호텔', region: '강릉', categories: ['STAY'], explicitTags: ['오션뷰'],
          nights: 2, startDate: { year: null, month: 1, day: 12 }, adults: 2,
        });
      }
      if (text.includes('항공권')) {
        return parsed({
          intent: 'FLIGHT_SEARCH', rewrittenQuery: '서울 → 오사카 항공권', nights: 3,
          flight: {
            origin: '인천', destination: '오사카', departYear: null, departMonth: 1, departDay: 12,
            oneWay: false, adults: 2, children: 0, infants: 0, extraConditions: [],
          },
        });
      }
      if (text.includes('아틀란티스')) return parsed({ region: '아틀란티스', categories: ['CAFE'] });
      if (text.includes('부산')) return parsed({ region: '부산', categories: ['CAFE'] });
      if (text.includes('그냥 카페')) return parsed({ categories: ['CAFE'] });
      return parsed({
        rewrittenQuery: '강릉 바다 보이는 연인 카페, 주차', region: '강능', categories: ['CAFE'], companion: '연인',
        explicitTags: ['오션뷰'], requiredFacilities: ['주차'],
      });
    };

    const res = await kakao('강능 바다 보이는 카페 연인이랑, 주차 되는 곳');
    expect(res.status).toBe(201);
    const [card, notice] = res.body.template.outputs;
    expect(card.listCard.header.title).toBe('강릉 카페 추천');
    // 주차 NO 인 경포로스터리는 빠지고, 확인 안 된 곳은 "확인 필요" 로 나온다.
    const titles = card.listCard.items.map((i: any) => i.title);
    expect(titles).toEqual(['안목바다카페', '솔숲카페']);
    expect(card.listCard.items[0].description).toBe('주차 확인 필요 · 강릉 안목');
    expect(card.listCard.items[0].imageUrl).toBe('https://img.test/a.jpg');
    expect(notice.simpleText.text).toContain('확인 필요');
    expect(notice.simpleText.text).not.toMatch(/사진 출처|검수 전/);
    expect(notice.simpleText.text).not.toContain('제휴링크');
    const url = card.listCard.items[0].link.web;
    expect(url).toMatch(/^http:\/\/testserver\/v2\/r\/[A-Za-z0-9_-]{12}$/);
    firstClick = clickIdOf(url);

    // 분석기에는 기준 목록이 enum 으로 간다.
    const call = ctx.openai.calls.find((c) => (c.format as any)?.name === 'v2_query')!;
    const schema = (call.format as any).schema;
    expect(schema.properties.categories.items.enum).toContain('CAFE');
  });

  it('⑤ /v2/r — 지도 링크는 카카오맵으로, 누를 때마다 센다', async () => {
    const first = await http().get(`/v2/r/${firstClick}`).redirects(0);
    expect(first.status).toBe(302);
    expect(first.headers.location).toBe(
      `https://map.kakao.com/link/map/${encodeURIComponent('안목바다카페')},37.772,128.948`,
    );
    await http().get(`/v2/r/${firstClick}`).redirects(0);
    await new Promise((r) => setTimeout(r, 50));
    const [rows]: any = await sql.query(
      'SELECT kind, place_id, click_count, target_url, message_id IS NOT NULL AS has_message FROM v2_outbound_links WHERE click_id = ?',
      [firstClick],
    );
    expect(rows[0]).toMatchObject({ kind: 'MAP', place_id: ids['안목바다카페'], click_count: 2, has_message: 1 });
    expect(rows[0].target_url).toContain('map.kakao.com');

    const links = await admin.get(`/outbound-links?placeId=${ids['안목바다카페']}`);
    expect(links.status).toBe(200);
    expect(links.body.items[0]).toMatchObject({ clickId: firstClick, clickCount: 2 });
  });

  it('⑥ "거기 근처" — 직전 추천 장소 기준으로 거리순 후보', async () => {
    const res = await kakao('거기 근처 카페');
    const card = res.body.template.outputs[0].listCard;
    expect(card.header.title).toBe('안목바다카페 근처 카페');
    expect(card.items[0].title).toBe('솔숲카페');
    expect(card.items[0].description).toMatch(/^\d(\.\d)?km|^\d+m/);
    // 분석기에 직전 추천 장소가 갔다.
    const last = ctx.openai.calls.filter((c) => (c.format as any)?.name === 'v2_query').pop()!;
    expect(last.input).toContain(`${ids['안목바다카페']}`);
  });

  it('⑦ 숙소 — 예약 링크에 날짜·인원이 붙고, 애드픽을 거쳐 보낸다', async () => {
    const res = await kakao('강릉 오션뷰 호텔 1월 12일부터 2박 2명');
    const [card, notice] = res.body.template.outputs;
    expect(card.listCard.items.map((i: any) => i.title)).toEqual(['파도호텔']);
    expect(notice.simpleText.text).toContain('체크인 2박, 성인 2명 기준');
    expect(notice.simpleText.text.split('\n')[0]).toContain('제휴링크');

    const clickId = clickIdOf(card.listCard.items[0].link.web);
    const [rows]: any = await sql.query('SELECT kind, merchant, source_url, identity_url FROM v2_outbound_links WHERE click_id = ?', [clickId]);
    expect(rows[0]).toMatchObject({ kind: 'BOOKING', merchant: 'trip', identity_url: 'https://kr.trip.com/hotels/detail/?hotelId=777' });
    expect(rows[0].source_url).toContain('hotelId=777');
    expect(rows[0].source_url).not.toBe(rows[0].identity_url);

    const go = await http().get(`/v2/r/${clickId}`).redirects(0);
    expect(go.status).toBe(302);
    // 테스트는 애드픽 키가 없어 링크 템플릿으로 바뀐다 (setup.ts). 어느 쪽이든 원래 주소를 싣는다.
    expect(decodeURIComponent(go.headers.location)).toContain('hotelId=777');
    await new Promise((r) => setTimeout(r, 50));
    const [cache]: any = await sql.query('SELECT merchant, source_url FROM v2_affiliate_links');
    expect(cache).toEqual([{ merchant: 'trip', source_url: rows[0].source_url }]);
  });

  it('⑧ 되묻기·모르는 지역', async () => {
    const ask = await kakao('그냥 카페');
    expect(ask.body.template.outputs[0].simpleText.text).toContain('어느 지역을 찾으세요?');
    const unknown = await kakao('아틀란티스 카페');
    expect(unknown.body.template.outputs[0].simpleText.text).toContain("'아틀란티스' 지역은 아직 준비되지 않았어요");
    // 시드에 있는 지역이면 "준비되지 않았어요" 가 아니라 "찾지 못했어요" 다 (장소가 없을 뿐).
    const empty = await kakao('부산 카페');
    expect(empty.body.template.outputs[0].simpleText.text).toContain('부산에서 카페를 아직 찾지 못했어요');
  });

  it('⑨ 항공권 — 기본 도시·공항으로 판매처 버튼 셋, 검색 기록이 남는다', async () => {
    // 도시·공항은 0012 시드가 깐다. 여기서 다시 등록하지 않는다 (중복이라 조용히 실패했다).
    const icn = await admin.get('/flight-airports/ICN');
    expect(icn.body).toMatchObject({ cityCode: 'SEL', name: '인천' });

    const res = await kakao('인천에서 오사카 항공권 1월 12일 3박 2명');
    const card = res.body.template.outputs[0].textCard;
    // 제목은 **사용자가 말한 쪽**이다 (DESIGN 12장). "인천" 은 공항을 고른 발화라 공항 이름이 찍힌다.
    // 도시는 서울 그대로라 검색 기록의 originCity 는 SEL 이다.
    expect(card.title).toBe('인천 → 오사카');
    expect(card.description).toContain('왕복 · 성인 2명');
    expect(card.description).toContain('판매처에서 확인');
    expect(card.buttons.map((b: any) => b.label)).toEqual(['트립닷컴에서 보기', '스카이스캐너에서 보기', '마이리얼트립에서 보기']);

    const searches = await admin.get('/flight-searches');
    expect(searches.body.items[0]).toMatchObject({ originCity: 'SEL', originAirport: 'ICN', destCity: 'OSA', adults: 2 });
    const [rows]: any = await sql.query("SELECT merchant FROM v2_outbound_links WHERE kind = 'FLIGHT' ORDER BY position");
    expect(rows.map((r: any) => r.merchant)).toEqual(['trip', 'skyscanner', 'myrealtrip']);
  });

  it('⑨-2 나라 → 도시 → 공항 선택 — 나라 목록은 도시 표에서 모으고, 나라 미정은 맨 뒤 한 줄이다', async () => {
    await sql.query("UPDATE v2_flight_cities SET country_code = NULL WHERE code = 'OSA'");
    const countries = await admin.get('/flight-countries');
    expect(countries.status).toBe(200);
    const items: any[] = countries.body.countries;
    const [cityTotal]: any = await sql.query('SELECT COUNT(*) AS n FROM v2_flight_cities');
    const [airportTotal]: any = await sql.query(
      'SELECT COUNT(*) AS n FROM v2_flight_airports a JOIN v2_flight_cities c ON c.code = a.city_code',
    );
    expect(items.reduce((n, c) => n + c.cityCount, 0)).toBe(Number(cityTotal[0].n));
    expect(items.reduce((n, c) => n + c.airportCount, 0)).toBe(Number(airportTotal[0].n));
    expect(items.at(-1)).toMatchObject({ countryCode: null });
    expect(new Set(items.map((c) => c.countryCode)).size).toBe(items.length);
    const [jp]: any = await sql.query("SELECT COUNT(*) AS n FROM v2_flight_cities WHERE country_code = 'JP'");
    expect(items.find((c) => c.countryCode === 'JP')?.cityCount).toBe(Number(jp[0].n));

    const unset = await admin.get('/flight-cities?countryCode=null&pageSize=100');
    expect(unset.body.items.map((c: any) => c.code)).toContain('OSA');
    const japan = await admin.get('/flight-cities?countryCode=JP&pageSize=100');
    expect(japan.body.items.length).toBe(Number(jp[0].n));
    expect(japan.body.items.every((c: any) => c.countryCode === 'JP')).toBe(true);
    const osaka = await admin.get('/flight-airports?cityCode=OSA');
    expect(osaka.body.items.map((a: any) => a.code)).toContain('KIX');
    await sql.query("UPDATE v2_flight_cities SET country_code = 'JP' WHERE code = 'OSA'");
  });

  /**
   * 수집 배치가 월별·날짜별을 같이 보낸다. 날짜를 말한 질문은 **그 일정의 날짜별이 먼저**고,
   * 날짜별이 없어지면 그 달 최저가로 넘어간다. 카카오 대화 기록을 늘리지 않게 발화 테스트로 본다.
   */
  it('⑨-3 예상가 — 날짜별이 정확히 맞으면 먼저, 없으면 그 달 최저가', async () => {
    const depart = resolveDate({ year: null, month: 1, day: 12 }, seoulToday())!;
    const back = addDays(depart, 3);
    const ingest = (body: unknown) =>
      http().post('/api/v2/flight-prices').set('X-Ingest-Token', 'ingest-token').send(body as object);

    const sent = await ingest({
      provider: 'it-batch',
      prices: [{ originCity: 'SEL', destCity: 'OSA', departMonth: monthOf(depart), nights: 4, pricePerAdult: 318400, currency: 'KRW' }],
      datedPrices: [
        { originCity: 'SEL', destCity: 'OSA', originAirport: 'ICN', departDate: depart, returnDate: back, pricePerAdult: 300000, currency: 'KRW' },
        { originCity: 'SEL', destCity: 'OSA', departDate: depart, returnDate: back, pricePerAdult: 289000, currency: 'KRW' },
        { originCity: 'SEL', destCity: 'OSA', departDate: depart, pricePerAdult: 150000, currency: 'KRW' },
      ],
    });
    expect(sent.status).toBe(201);
    expect(sent.body).toMatchObject({
      saved: 1,
      rejected: 0,
      dated: { saved: 1, rejected: 1, errors: [{ index: 2, reason: expect.stringContaining('왕복만') }] },
    });
    // 같은 일정은 한 행이다 — 싼 쪽이 남고, 공항은 참고값이라 칸을 가르지 않는다.
    const [dated]: any = await sql.query(
      "SELECT id, origin_airport, price_per_adult, provider FROM v2_flight_prices WHERE origin_city = 'SEL' AND dest_city = 'OSA'",
    );
    expect(dated).toEqual([{ id: expect.any(Number), origin_airport: null, price_per_adult: 289000, provider: 'it-batch' }]);
    // 다시 보내도 늘지 않는다 (덮어쓴다).
    await ingest({ provider: 'it-batch', datedPrices: [{ originCity: 'SEL', destCity: 'OSA', departDate: depart, returnDate: back, pricePerAdult: 289000, currency: 'KRW' }] });
    expect((await admin.get('/flight-prices?originCity=SEL')).body.pagination.total).toBe(1);

    const sessions: number[] = [];
    const ask = async () => {
      const run = await admin.post('/test-runs', { utterance: '인천에서 오사카 항공권 1월 12일 3박 2명' });
      sessions.push(run.body.sessionId);
      return run.body.response.template.outputs[0].textCard.description;
    };
    expect(await ask()).toContain('이 날짜 왕복 기준 1인 예상 최저가 289,000원');

    // 날짜별이 없어지면 그 달 최저가로 넘어간다.
    expect((await admin.del(`/flight-prices/${dated[0].id}`)).status).toBe(200);
    expect(await ask()).toContain(`${monthLabel(monthOf(depart))} 왕복 기준 1인 예상 최저가 318,400원`);

    await sql.query("DELETE FROM v2_flight_month_prices WHERE provider = 'it-batch'");
    // ⑪ 이 발화 테스트 기록을 센다. 여기서 만든 것은 지운다.
    for (const id of sessions) expect((await admin.del(`/test-sessions/${id}`)).status).toBe(200);
  });

  /**
   * "1월 비행기 가장 싼 곳" → 싼 노선 셋을 버튼으로 → 누르면 그 노선을 그 달로 다시 묻는 문장이
   * 들어와 그 달 예상가와 판매처 링크 셋이 나온다. 나라를 말하면 그 나라 도시만.
   */
  it('⑨-5 최저가 노선 — 가장 싼 셋을 버튼으로, 누르면 그 달 예상가와 판매처 링크', async () => {
    const jan = resolveMonth({ month: 1 }, seoulToday())!;
    const [names]: any = await sql.query("SELECT code, name, country_code FROM v2_flight_cities WHERE code IN ('CJU', 'FUK', 'TYO', 'OSA')");
    const nameOf = Object.fromEntries(names.map((r: any) => [r.code, r.name]));
    expect(names.filter((r: any) => r.country_code === 'JP').length).toBe(3);

    const prev = ctx.openai.handlers.v2_query;
    ctx.openai.handlers.v2_query = (req) => {
      const text = utteranceIn(req);
      const flight = {
        origin: null, destination: null, departYear: null, departMonth: null, departDay: null,
        oneWay: false, adults: 1, children: 0, infants: 0, extraConditions: [], cheapest: false,
      };
      const pressed = /^서울에서 (\S+) (\d{4})년 (\d{1,2})월 항공권$/.exec(text);
      if (pressed) {
        return parsed({
          intent: 'FLIGHT_SEARCH', rewrittenQuery: text,
          flight: { ...flight, origin: '서울', destination: pressed[1], departYear: Number(pressed[2]), departMonth: Number(pressed[3]) },
        });
      }
      if (text.includes('가장 싼')) {
        return parsed({
          intent: 'FLIGHT_SEARCH', rewrittenQuery: text,
          flight: { ...flight, cheapest: true, departMonth: 1, destination: text.includes('일본') ? '일본' : null },
        });
      }
      return prev(req);
    };

    const sent = await http().post('/api/v2/flight-prices').set('X-Ingest-Token', 'ingest-token').send({
      provider: 'it-cheap',
      prices: [
        { originCity: 'SEL', destCity: 'CJU', departMonth: jan, pricePerAdult: 59000, currency: 'KRW' },
        { originCity: 'SEL', destCity: 'FUK', departMonth: jan, pricePerAdult: 99000, currency: 'KRW' },
        { originCity: 'SEL', destCity: 'OSA', departMonth: jan, pricePerAdult: 129000, currency: 'KRW' },
        { originCity: 'SEL', destCity: 'TYO', departMonth: jan, pricePerAdult: 189000, currency: 'KRW' },
        // 다른 달은 견주지 않는다.
        { originCity: 'SEL', destCity: 'TYO', departMonth: addMonths(jan, 1), pricePerAdult: 10000, currency: 'KRW' },
      ],
    });
    expect(sent.body).toMatchObject({ saved: 5, rejected: 0 });

    const sessions: number[] = [];
    const run = async (utterance: string) => {
      const res = await admin.post('/test-runs', { utterance });
      expect(res.status).toBe(201);
      sessions.push(res.body.sessionId);
      return res.body.response.template.outputs[0].textCard;
    };

    // 국내선도 같이 견준다 — 서울에서 1월에 가장 싼 셋.
    const all = await run('1월 비행기 가장 싼곳');
    expect(all.title).toBe(`${monthLabel(jan)} 서울 출발 최저가`);
    expect(all.buttons.map((b: any) => b.messageText)).toEqual(
      ['CJU', 'FUK', 'OSA'].map((c) => `서울에서 ${nameOf[c]} ${monthLabel(jan)} 항공권`),
    );
    expect(all.description).toContain(`1. ${nameOf.CJU} 59,000원`);

    // 나라를 말하면 그 나라 도시만.
    const japan = await run('1월 일본 비행기 가장 싼곳');
    expect(japan.title).toBe(`${monthLabel(jan)} 서울 출발 일본 최저가`);
    expect(japan.buttons.map((b: any) => b.messageText)).toEqual(
      ['FUK', 'OSA', 'TYO'].map((c) => `서울에서 ${nameOf[c]} ${monthLabel(jan)} 항공권`),
    );

    // 버튼을 누르면 그 문장이 발화로 들어온다 — 그 달 예상가와 판매처 링크 셋.
    const picked = await run(japan.buttons[0].messageText);
    expect(picked.description).toContain(`${monthLabel(jan)} 중 왕복`);
    expect(picked.description).toContain(`${monthLabel(jan)} 왕복 기준 1인 예상 최저가 99,000원`);
    expect(picked.buttons.length).toBe(3);
    expect(picked.buttons.every((b: any) => b.action === 'webLink')).toBe(true);

    ctx.openai.handlers.v2_query = prev;
    await sql.query("DELETE FROM v2_flight_month_prices WHERE provider = 'it-cheap'");
    // ⑪ 이 발화 테스트 기록을 센다. 여기서 만든 것은 지운다.
    for (const id of sessions) expect((await admin.del(`/test-sessions/${id}`)).status).toBe(200);
  });

  /**
   * 관리 화면이 이름을 보여 주려고 다른 표를 통째로 받아 오지 않게, 목록에 이름이 같이 온다.
   * 드롭다운·배치 현황처럼 전부 받는 표는 한 번에 1000 줄까지.
   */
  it('⑨-4 목록의 이름 칸 — 코드·id 옆에 이름, 없으면 null · 전부 받는 표는 1000 줄까지', async () => {
    const [cityRows]: any = await sql.query(
      'SELECT c.code, r.name FROM v2_flight_cities c LEFT JOIN v2_regions r ON r.id = c.region_id',
    );
    const cities = await admin.get('/flight-cities?pageSize=1000');
    expect(cities.status).toBe(200);
    expect(cities.body.pagination).toMatchObject({ total: cityRows.length, hasNext: false });
    expect(Object.fromEntries(cities.body.items.map((c: any) => [c.code, c.regionName]))).toEqual(
      Object.fromEntries(cityRows.map((r: any) => [r.code, r.name])),
    );
    expect(cities.body.items.find((c: any) => c.code === 'PUS').regionName).toBe('부산');

    // 지역이 비어 있으면 null. 이름 칸은 보낼 수 없다.
    expect((await admin.post('/flight-cities', { code: 'ZZQ', name: '테스트시', regionName: '부산' })).status).toBe(400);
    const made = await admin.post('/flight-cities', { code: 'ZZQ', name: '테스트시' });
    expect(made.status).toBe(201);
    expect(made.body).toMatchObject({ regionId: null, regionName: null });
    expect((await admin.del('/flight-cities/ZZQ')).status).toBe(200);

    const [routeRows]: any = await sql.query(
      `SELECT b.id, o.name AS origin, d.name AS dest FROM v2_flight_batch_routes b
         JOIN v2_flight_cities o ON o.code = b.origin_city JOIN v2_flight_cities d ON d.code = b.dest_city`,
    );
    expect(routeRows.length).toBeGreaterThan(100);
    const routes = await admin.get('/flight-batch-routes?pageSize=1000');
    expect(routes.body.items.length).toBe(routeRows.length);
    expect(Object.fromEntries(routes.body.items.map((r: any) => [r.id, [r.originName, r.destName]]))).toEqual(
      Object.fromEntries(routeRows.map((r: any) => [r.id, [r.origin, r.dest]])),
    );

    await sql.query(
      "INSERT INTO v2_flight_month_prices (origin_city, dest_city, depart_month, price_per_adult, currency, provider, fetched_at) VALUES ('SEL', 'OSA', '2099-01', 1000, 'KRW', 'it-names', NOW(3))",
    );
    const month = await admin.get('/flight-month-prices?provider=it-names');
    expect(month.body.items).toEqual([expect.objectContaining({ originCity: 'SEL', originName: '서울', destCity: 'OSA', destName: '오사카' })]);
    await sql.query("DELETE FROM v2_flight_month_prices WHERE provider = 'it-names'");

    const [[pus]]: any = await sql.query("SELECT region_id FROM v2_flight_cities WHERE code = 'PUS'");
    await sql.query(
      "INSERT INTO v2_place_fill_logs (region_id, category, status, searched_at) VALUES (?, 'CAFE', 'DONE', NOW(3))",
      [pus.region_id],
    );
    const logs = await admin.get(`/place-fill-logs?regionId=${pus.region_id}`);
    expect(logs.body.items).toEqual([expect.objectContaining({ regionId: pus.region_id, regionName: '부산' })]);
    await sql.query('DELETE FROM v2_place_fill_logs WHERE region_id = ?', [pus.region_id]);

    // 상한: 지역·항공 도시·배치 노선만 1000, 나머지는 100 그대로.
    expect((await admin.get('/regions?pageSize=1000')).status).toBe(200);
    expect((await admin.get('/regions?pageSize=1001')).status).toBe(400);
    expect((await admin.get('/flight-airports?pageSize=1000')).status).toBe(400);
    expect((await admin.get('/flight-airports?pageSize=100')).status).toBe(200);
  });

  it('⑩ 대화 기록 — 한 세션에 USER·ASSISTANT 가 번갈아, 분석 결과와 추천 장소가 남는다', async () => {
    const sessions = await admin.get('/chat-sessions');
    expect(sessions.body.pagination.total).toBe(1);
    const messages = await admin.get(`/chat-messages?sessionId=${sessions.body.items[0].id}&pageSize=100&sort=order`);
    expect(messages.status).toBe(200);
    const items = messages.body.items;
    expect(items).toHaveLength(14); // 일곱 턴 × (USER + ASSISTANT)
    expect(items[0]).toMatchObject({ role: 'USER', rewrittenQuery: '강릉 바다 보이는 연인 카페, 주차' });
    expect(items[0].parsedQuery).toMatchObject({ intent: 'PLACE_RECOMMEND', region: '강능' });
    expect(items[1]).toMatchObject({ role: 'ASSISTANT', placeIds: [ids['안목바다카페'], ids['솔숲카페']] });

    // v1 users 의 활동 칸도 올라간다 — 관리 화면 사용자 목록이 이 값을 쓴다.
    const [users]: any = await sql.query(
      'SELECT message_count, last_seen_at > first_seen_at AS seen FROM users WHERE id = ?',
      [sessions.body.items[0].userId],
    );
    expect(users[0]).toMatchObject({ message_count: 7, seen: 1 });
  });

  it('⑪ 관리 화면 발화 테스트 — 분석·점수·카드를 보여주고, 카카오 쪽 기록에는 남기지 않는다', async () => {
    const count = async (table: string) => {
      const [rows]: any = await sql.query(`SELECT COUNT(*) AS n FROM ${table}`);
      return Number(rows[0].n);
    };
    const before = {
      chat: await count('v2_chat_messages'),
      links: await count('v2_outbound_links'),
      flights: await count('v2_flight_searches'),
      users: await count('users'),
    };
    const [[user]]: any = await sql.query('SELECT message_count FROM users LIMIT 1');

    const first = await admin.post('/test-runs', { utterance: '강능 바다 보이는 카페 연인이랑, 주차 되는 곳' });
    expect(first.status).toBe(201);
    expect(first.body).toMatchObject({
      intent: 'PLACE_RECOMMEND',
      replyText: '추천: 안목바다카페, 솔숲카페',
      placeIds: [ids['안목바다카페'], ids['솔숲카페']],
      error: null,
      createdBy: 'X-Debug-Token',
    });
    expect(first.body.parsedQuery).toMatchObject({ region: '강능', requiredFacilities: ['주차'] });
    const trace = first.body.trace;
    expect(trace).toMatchObject({ stage: 'places', region: { name: '강릉', level: 'CITY' } });
    expect(trace.search).toMatchObject({
      mode: 'region',
      embedding: 'used',
      candidateCount: 3,
      excludedByFacility: [{ id: ids['경포로스터리'], name: '경포로스터리', facilities: ['주차'] }],
      wantedTags: { 오션뷰: 1, 연인: 1 },
    });
    expect(trace.search.ranked[0]).toMatchObject({
      name: '안목바다카페', picked: true, auto: true, unconfirmed: ['주차'], matchedTags: { 오션뷰: 0.95, 연인: 0.8 },
    });
    // 카드는 카카오와 같고, 링크만 /v2/r 대신 원래 주소다.
    const card = first.body.response.template.outputs[0].listCard;
    expect(card.header.title).toBe('강릉 카페 추천');
    expect(card.items[0].link.web).toContain('map.kakao.com');
    expect(first.body.totalMs).toBeGreaterThanOrEqual(0);

    // 같은 세션으로 이어 물으면 앞 추천이 "거기" 가 된다.
    const next = await admin.post('/test-runs', { utterance: '거기 근처 카페', sessionId: first.body.sessionId });
    expect(next.body.trace).toMatchObject({ stage: 'places', center: { name: '안목바다카페' } });
    expect(next.body.trace.history).toHaveLength(2);
    expect(next.body.trace.recentPlaces.map((p: any) => p.name)).toEqual(['안목바다카페', '솔숲카페']);

    // 항공권도 검색 기록 없이 돈다.
    const flight = await admin.post('/test-runs', { utterance: '인천에서 오사카 항공권 1월 12일 3박 2명' });
    expect(flight.body.trace).toMatchObject({ stage: 'flight', flight: { origin: 'SEL', destination: 'OSA' } });
    expect(flight.body.trace.links).toHaveLength(3);

    expect({
      chat: await count('v2_chat_messages'),
      links: await count('v2_outbound_links'),
      flights: await count('v2_flight_searches'),
      users: await count('users'),
    }).toEqual(before);
    const [[after]]: any = await sql.query('SELECT message_count FROM users LIMIT 1');
    expect(after.message_count).toBe(user.message_count);

    // 기록 보기
    const sessions = await admin.get('/test-sessions');
    expect(sessions.body.items.map((x: any) => x.title)).toEqual([
      '인천에서 오사카 항공권 1월 12일 3박 2명',
      '강능 바다 보이는 카페 연인이랑, 주차 되는 곳',
    ]);
    const runs = await admin.get(`/test-runs?sessionId=${first.body.sessionId}&sort=order`);
    expect(runs.body.items.map((r: any) => r.utterance)).toEqual(['강능 바다 보이는 카페 연인이랑, 주차 되는 곳', '거기 근처 카페']);

    expect((await admin.post('/test-runs', { utterance: '' })).status).toBe(400);
    expect((await admin.post('/test-runs', { utterance: 'x', sessionId: 99999 })).status).toBe(404);

    // 세션을 지우면 실행도 지워진다.
    expect((await admin.del(`/test-sessions/${first.body.sessionId}`)).status).toBe(200);
    expect((await admin.get(`/test-runs?sessionId=${first.body.sessionId}`)).body.pagination.total).toBe(0);
  });

  it('⑫ 지우기 — 클릭 기록이 가리키는 장소는 409, 아니면 딸린 것까지 지운다', async () => {
    expect((await admin.del(`/places/${ids['안목바다카페']}`)).status).toBe(409);
    const fresh = await admin.post('/places', { regionId: ids.anmok, category: 'BEACH', name: '안목해변', lat: 37.77, lng: 128.95 });
    const id = fresh.body.place.id;
    await admin.put(`/places/${id}/attraction`, { attractionType: 'NATURE', admissionFee: 0 });
    await admin.put(`/places/${id}/tags`, { tags: [{ tagId: tagId['오션뷰'], score: 0.9 }] });
    await admin.put(`/places/${id}/hours`, { hours: [{ dayOfWeek: 1, open: '00:00', close: '24:00' }] });
    const gone = await admin.del(`/places/${id}`);
    expect(gone.status).toBe(200);
    expect(gone.body.name).toBe('안목해변');
    expect((await admin.get(`/places/${id}`)).status).toBe(404);
    const [left]: any = await sql.query(
      'SELECT (SELECT COUNT(*) FROM v2_place_tags WHERE place_id = ?) + (SELECT COUNT(*) FROM v2_place_hours WHERE place_id = ?) + (SELECT COUNT(*) FROM v2_attraction_details WHERE place_id = ?) AS n',
      [id, id, id],
    );
    expect(Number(left[0].n)).toBe(0);
    // 지역 태그
    const rt = await admin.put(`/regions/${ids.gangneung}/tags`, { tags: [{ tagId: tagId['오션뷰'], score: 0.9 }] });
    expect(rt.body.tags).toEqual([expect.objectContaining({ name: '오션뷰', score: 0.9, source: 'MANUAL' })]);
    // 지역을 가리키는 장소가 있으면 지역은 못 지운다.
    expect((await admin.del(`/regions/${ids.anmok}`)).status).toBe(409);
  });

  it('⑬ 지역 시드를 다시 돌려도 늘지 않는다 — 이름·별칭이 겹치는 지역은 있는 행을 쓴다', async () => {
    // 관리 화면에서 이름을 바꾼 지역도 별칭이 겹치면 같은 지역이다.
    await sql.query("UPDATE v2_regions SET name = '강원도', aliases = JSON_ARRAY('강원') WHERE name = '강원' AND level = 'STATE'");
    await sql.query("UPDATE v2_flight_cities SET region_id = NULL WHERE code = 'PUS'");
    const [[before]]: any = await sql.query('SELECT COUNT(*) AS n FROM v2_regions');

    const seed = readFileSync(join(__dirname, '../db/mysql/0018_v2_regions_seed.sql'), 'utf8');
    for (const statement of splitStatements(seed)) await sql.query(statement);

    const [[after]]: any = await sql.query('SELECT COUNT(*) AS n FROM v2_regions');
    expect(Number(after.n)).toBe(Number(before.n));
    const [[gw]]: any = await sql.query("SELECT name FROM v2_regions WHERE level = 'STATE' AND country_code = 'KR' AND JSON_CONTAINS(aliases, '\"강원\"')");
    expect(gw.name).toBe('강원도');
    // 비어 있던 항공 도시 연결은 다시 채운다.
    const [[pus]]: any = await sql.query("SELECT r.name FROM v2_flight_cities c JOIN v2_regions r ON r.id = c.region_id WHERE c.code = 'PUS'");
    expect(pus.name).toBe('부산');
    const [left]: any = await sql.query("SHOW TABLES LIKE 'v2_seed_regions'");
    expect(left).toEqual([]);
  });
});
