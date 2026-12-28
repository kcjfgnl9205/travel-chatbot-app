import request from 'supertest';

import { BEARER_SCHEME, DEBUG_TOKEN_SCHEME, swaggerDocument } from '../src/swagger';
import { TestApp, createApp, kakaoPayload } from './helpers';

/**
 * v2 관리 API(`/api/v2/admin/*`)도 v1 관리 API 와 같은 약속을 지킨다 ([admin-spec.spec.ts](./admin-spec.spec.ts)).
 * 화면(bot-admin)은 명세로 타입을 만들고, 경로는 명세에서 읽어 전부 두드린다.
 */
describe('v2 관리 API 명세', () => {
  let ctx: TestApp;
  let doc: ReturnType<typeof swaggerDocument>;
  const saved = process.env.DEBUG_TOKEN;

  beforeAll(async () => {
    process.env.DEBUG_TOKEN = 'v2-spec-token';
    ctx = await createApp();
    doc = swaggerDocument(ctx.app);
  });
  afterAll(async () => {
    await ctx.app.close();
    process.env.DEBUG_TOKEN = saved;
  });

  const operations = () =>
    Object.entries(doc.paths)
      .filter(([path]) => path.startsWith('/api/v2/admin/'))
      .flatMap(([path, item]) =>
        Object.entries(item as Record<string, any>).map(([method, op]) => ({ path, method, op })),
      );
  const resolve = (schema: any): any =>
    schema?.$ref ? doc.components?.schemas?.[schema.$ref.split('/').pop()] : schema;

  it('모든 표가 잡힌다', () => {
    const paths = new Set(operations().map((o) => o.path));
    for (const p of [
      'regions', 'categories', 'tag-types', 'tags', 'facilities', 'places', 'place-links', 'room-types',
      'flight-cities', 'flight-airports', 'flight-countries', 'flight-batch-routes', 'flight-prices', 'flight-searches',
      'outbound-links', 'affiliate-links', 'place-fill-logs', 'chat-sessions', 'chat-messages', 'courses', 'course-items', 'test-sessions', 'test-runs',
    ]) {
      expect({ p, has: paths.has(`/api/v2/admin/${p}`) }).toEqual({ p, has: true });
    }
    expect(paths.has('/api/v2/admin/places/{id}/tags/generate')).toBe(true);
    expect(paths.has('/api/v2/admin/regions/{id}/tags')).toBe(true);
  });

  it('보안 스키마로 열리고, 성공 응답마다 스키마, 쓰기에는 body 스키마가 있다', () => {
    const loose: string[] = [];
    for (const { path, method, op } of operations()) {
      const where = `${method.toUpperCase()} ${path}`;
      expect({ where, security: op.security }).toEqual({
        where,
        security: expect.arrayContaining([{ [BEARER_SCHEME]: [] }, { [DEBUG_TOKEN_SCHEME]: [] }]),
      });
      const ok = Object.entries(op.responses ?? {}).filter(([code]) => /^2\d\d$/.test(code));
      const typed = ok.filter(([, r]: [string, any]) => r?.content?.['application/json']?.schema);
      expect({ where, typed: typed.length > 0 }).toEqual({ where, typed: true });

      const body = op.requestBody?.content?.['application/json']?.schema;
      // 버튼 하나로 도는 작업(`tags/generate`, `embeddings/fill`, `places/fill/next`)은
      // 몸통이 없다 — 무엇을 할지는 경로와 쿼리로 다 적혀 있다.
      const writes =
        ['patch', 'put'].includes(method) ||
        (method === 'post' && !/generate|embedding|fill\/next|images\/fill|\/image(\/find)?$/.test(path));
      if (writes) expect({ where, body: Boolean(body) }).toEqual({ where, body: true });

      for (const res of typed) {
        const schema = resolve((res[1] as any).content['application/json'].schema);
        for (const [name, prop] of Object.entries<any>(schema?.properties ?? {})) {
          const p = prop.type === 'array' ? prop.items : prop;
          const known = p.$ref || p.allOf || p.properties || p.additionalProperties || p.type !== 'object';
          if (!known) loose.push(`${where}.${name}`);
        }
      }
    }
    expect(loose).toEqual([]);
  });

  it('목록에 이름 칸이 있고(읽기 전용 — 등록·수정 body 에는 없다), 전부 받는 표는 pageSize 1000 까지', () => {
    const schemas = doc.components?.schemas as Record<string, any>;
    const names: Record<string, string[]> = {
      V2FlightCity: ['regionName'],
      V2FlightBatchRoute: ['originName', 'destName'],
      V2FlightMonthPrice: ['originName', 'destName'],
      V2Course: ['regionName'],
      V2PlaceFillLog: ['regionName', 'categoryName'],
      V2Place: ['regionName', 'categoryName'],
      V2Tag: ['typeName'],
    };
    for (const [dto, keys] of Object.entries(names)) {
      for (const key of keys) {
        expect({ dto, key, prop: schemas[`${dto}Dto`].properties[key] }).toMatchObject({
          dto,
          key,
          prop: { type: 'string', nullable: true },
        });
        for (const body of [`${dto}CreateBody`, `${dto}UpdateBody`]) {
          expect({ body, key, has: Boolean(schemas[body]?.properties?.[key]) }).toEqual({ body, key, has: false });
        }
      }
    }
    const sizeOf = (path: string) =>
      (doc.paths[`/api/v2/admin/${path}`] as any).get.parameters.find((p: any) => p.name === 'pageSize').description;
    for (const path of ['regions', 'flight-cities', 'flight-batch-routes']) expect(sizeOf(path)).toContain('1~1000');
    expect(sizeOf('flight-airports')).toContain('1~100 ');
  });

  it('목록 응답에는 pagination 이 있다', () => {
    for (const { path, method, op } of operations()) {
      const where = `${method.toUpperCase()} ${path}`;
      const body = resolve((op.responses?.['200'] ?? op.responses?.['201'])?.content?.['application/json']?.schema);
      if (body?.properties?.items?.type !== 'array') continue;
      expect({ where, pagination: Boolean(body.properties.pagination) }).toEqual({ where, pagination: true });
    }
  });

  it('토큰이 없거나 틀리면 전부 401 이다', async () => {
    const server = ctx.app.getHttpServer();
    for (const { path, method } of operations()) {
      const url = path.replace(/\{[^}]+\}/g, '1');
      const where = `${method.toUpperCase()} ${path}`;
      const none = await (request(server) as any)[method](url);
      const wrong = await (request(server) as any)[method](url).set('X-Debug-Token', 'nope');
      expect({ where, none: none.status, wrong: wrong.status }).toEqual({ where, none: 401, wrong: 401 });
    }
  });

  it('맞는 토큰이면 가드를 지난다 — DB 가 없으면 503', async () => {
    const res = await request(ctx.app.getHttpServer()).get('/api/v2/admin/regions').set('X-Debug-Token', 'v2-spec-token');
    expect(res.status).toBe(503);
  });

  it('카카오 v2 는 DB 가 없어도 200 + 안내 문구다 (카카오에 500 을 주지 않는다)', async () => {
    const res = await request(ctx.app.getHttpServer())
      .post('/api/v2/kakao/router')
      .send(kakaoPayload('@가자고 강릉 카페 추천해줘'));
    expect(res.status).toBe(201);
    expect(res.body.version).toBe('2.0');
    expect(res.body.template.outputs[0].simpleText.text).toContain('문제가 생겼어요');
  });

  it('/v2/r 의 모르는 clickId 는 404 화면이다', async () => {
    const res = await request(ctx.app.getHttpServer()).get('/v2/r/doesnotexist');
    expect(res.status).toBe(404);
    expect(res.text).toContain('링크 정보를 불러오지 못했어요');
  });
});
