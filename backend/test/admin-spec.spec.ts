import request from 'supertest';

import { BEARER_SCHEME, DEBUG_TOKEN_SCHEME, swaggerDocument } from '../src/swagger';
import { TestApp, createApp } from './helpers';

/**
 * **관리 API 전부**(`/api/v1/admin/*`)에 대한 공통 약속.
 *
 * 관리 화면은 명세(Swagger)로 클라이언트 타입을 만든다. 그래서 명세가 곧 계약이다 —
 *
 *   · 토큰은 **보안 스키마**로 선언한다. 헤더 파라미터로 두면 생성된 함수마다 토큰 인자가
 *     생겨서, 화면이 부를 때마다 넘겨야 한다. 실제로 `@ApiHeader` 와 메서드 인자
 *     `@Headers('x-debug-token')` 가 각각 잡혀 **한 경로에 두 번** 나가고 있었다.
 *   · 성공 응답에 **스키마**가 있다. 없으면 화면 쪽 타입이 전부 unknown 이 된다.
 *   · **토큰 없이는 401 이다.** 새 경로에 가드를 빠뜨리면 사용자 발화가 그대로 열린다.
 *     그래서 명세에서 경로를 읽어 **전부 HTTP 로** 두드려 본다 — 목록을 손으로 적으면
 *     새 경로가 거기서도 빠진다.
 */
describe('관리 API 명세', () => {
  let ctx: TestApp;
  let doc: ReturnType<typeof swaggerDocument>;
  const saved = process.env.DEBUG_TOKEN;

  beforeAll(async () => {
    process.env.DEBUG_TOKEN = 'admin-spec-token';
    ctx = await createApp();
    doc = swaggerDocument(ctx.app);
  });
  afterAll(async () => {
    await ctx.app.close();
    process.env.DEBUG_TOKEN = saved;
  });

  const operations = (prefix = '/api/v1/admin/') =>
    Object.entries(doc.paths)
      .filter(([path]) => path.startsWith(prefix))
      .flatMap(([path, item]) =>
        Object.entries(item as Record<string, any>).map(([method, op]) => ({ path, method, op })),
      );

  it('관리 경로가 다 잡힌다 (통계·관광지·정비)', () => {
    const paths = new Set(operations().map((o) => o.path));
    expect([...paths].some((p) => p.startsWith('/api/v1/admin/analytics/'))).toBe(true);
    expect([...paths].some((p) => p.startsWith('/api/v1/admin/attractions'))).toBe(true);
    expect(paths.has('/api/v1/admin/reset')).toBe(true);
    expect(operations().length).toBeGreaterThanOrEqual(18);
  });

  it('토큰은 보안 스키마로 선언하고(로그인 토큰 또는 X-Debug-Token), 헤더 파라미터로는 안 나간다', () => {
    expect(doc.components?.securitySchemes?.[DEBUG_TOKEN_SCHEME]).toEqual(
      expect.objectContaining({ type: 'apiKey', in: 'header', name: 'X-Debug-Token' }),
    );
    expect(doc.components?.securitySchemes?.[BEARER_SCHEME]).toEqual(
      expect.objectContaining({ type: 'http', scheme: 'bearer' }),
    );
    for (const { path, method, op } of operations()) {
      const where = `${method.toUpperCase()} ${path}`;
      expect({ where, security: op.security }).toEqual({
        where,
        // 항목끼리는 "또는" 이다 — 둘 중 아무거나로 열린다.
        security: expect.arrayContaining([{ [BEARER_SCHEME]: [] }, { [DEBUG_TOKEN_SCHEME]: [] }]),
      });
      const headers = (op.parameters ?? []).filter(
        (p: any) => p.in === 'header' && /^x-debug-token$/i.test(p.name),
      );
      expect({ where, headers }).toEqual({ where, headers: [] });
    }
  });

  it('성공 응답마다 스키마가 있다 (관리 API + 계정 API)', () => {
    expect(operations('/api/v1/auth/').length).toBe(3);
    for (const { path, method, op } of [...operations(), ...operations('/api/v1/auth/')]) {
      const where = `${method.toUpperCase()} ${path}`;
      const ok = Object.entries(op.responses ?? {}).filter(([code]) => /^2\d\d$/.test(code));
      const typed = ok.filter(([, r]: [string, any]) => r?.content?.['application/json']?.schema);
      expect({ where, typed: typed.length > 0 }).toEqual({ where, typed: true });
    }
  });

  /**
   * **목록이면 페이지가 있다** (docs/PAGINATION.md). 응답에 `items` 배열이 있으면
   * `pagination` 도 있어야 한다. 페이지를 안 다는 목록은 아래에 **이유와 함께** 적는다 —
   * 이유 없이 빠진 새 목록 API 는 여기서 걸린다.
   */
  const UNPAGED: Record<string, string> = {
    // 드래그 정렬이 도시 목록을 통째로 보내는 것을 전제한다. 잘라 주면 순서가 겹친다.
    'GET /api/v1/admin/attractions/order': '도시 하나의 전체 목록이 필요하다 (정렬 화면)',
    // 나라 고르기 드롭다운. 많아야 수십이다.
    'GET /api/v1/admin/attractions/countries': '나라 수만큼뿐이다 (드롭다운)',
    // 카드 줄 수만큼(최대 20)이다.
    'GET /api/v1/admin/analytics/positions': '줄 위치 수만큼뿐이다',
    // 고칠 수 있는 문구 목록. 코드에 정해진 25개 안팎이다.
    'GET /api/v1/admin/messages': '문구 수가 코드로 정해져 있다 (25개 안팎)',
  };

  /**
   * 관리 화면은 명세로 요청·응답 타입을 만든다. `string | null` 칸에 `type: String` 을 빠뜨리면
   * 그 칸이 `object` 로 나가고, 화면은 임시 타입 우회를 둬야 한다 (실제로 관광지 수정 body 의
   * area·nameEn·imageUrl 이 그랬다). 요청 body 를 인라인 타입으로 받으면 명세에 body 가 아예 없다.
   */
  it('요청·응답의 칸이 정체 모를 object 로 나가지 않고, 쓰기 요청에는 body 스키마가 있다', () => {
    const resolve = (schema: any): any =>
      schema?.$ref ? doc.components?.schemas?.[schema.$ref.split('/').pop()] : schema;
    const loose: string[] = [];
    const seen = new Set<any>();
    const check = (where: string, raw: any) => {
      const schema = resolve(raw);
      if (!schema || seen.has(schema)) return;
      seen.add(schema);
      for (const [name, prop] of Object.entries<any>(schema.properties ?? {})) {
        const p = prop.type === 'array' ? prop.items : prop;
        // allOf + nullable 은 "null 일 수 있는 $ref" 의 표준 표기다 — 정체가 있다.
        const known = p.$ref || p.allOf || p.properties || p.additionalProperties || p.type !== 'object';
        if (!known) loose.push(`${where}.${name}`);
        if (p.$ref) check(`${where}.${name}`, p);
        for (const part of p.allOf ?? []) check(`${where}.${name}`, part);
      }
    };

    for (const { path, method, op } of [...operations(), ...operations('/api/v1/auth/')]) {
      const where = `${method.toUpperCase()} ${path}`;
      const content = op.requestBody?.content ?? {};
      const body = content['application/json']?.schema ?? content['multipart/form-data']?.schema;
      if (['post', 'patch', 'put'].includes(method)) {
        expect({ where, body: Boolean(body && (body.$ref || body.properties)) }).toEqual({ where, body: true });
      }
      check(`${where} body`, body);
      for (const res of Object.values<any>(op.responses ?? {})) check(`${where} res`, res.content?.['application/json']?.schema);
    }
    expect(loose).toEqual([]);
  });

  it('목록 응답에는 pagination 이 있다 (예외는 이유와 함께 UNPAGED 에)', () => {
    const resolve = (schema: any): any =>
      schema?.$ref ? doc.components?.schemas?.[schema.$ref.split('/').pop()] : schema;
    for (const { path, method, op } of operations()) {
      const where = `${method.toUpperCase()} ${path}`;
      const ok = op.responses?.['200'] ?? op.responses?.['201'];
      const body = resolve(ok?.content?.['application/json']?.schema);
      if (body?.properties?.items?.type !== 'array' || UNPAGED[where]) continue;
      expect({ where, pagination: Boolean(body.properties.pagination) }).toEqual({ where, pagination: true });
    }
    // 예외 목록이 실제 경로를 가리키는지 — 경로가 바뀌면 예외가 조용히 죽는다.
    const known = new Set(operations().map(({ path, method }) => `${method.toUpperCase()} ${path}`));
    expect(Object.keys(UNPAGED).filter((k) => !known.has(k))).toEqual([]);
  });

  it('토큰이 없거나 틀리면 전부 401 이다 — 가드를 빠뜨린 경로가 없다', async () => {
    const server = ctx.app.getHttpServer();
    for (const { path, method } of operations()) {
      const url = path.replace(/\{[^}]+\}/g, '1');
      const where = `${method.toUpperCase()} ${path}`;
      const none = await (request(server) as any)[method](url);
      const wrong = await (request(server) as any)[method](url).set('X-Debug-Token', 'nope');
      expect({ where, none: none.status, wrong: wrong.status }).toEqual({ where, none: 401, wrong: 401 });
    }
  });

  it('맞는 토큰이면 가드를 지난다', async () => {
    const res = await request(ctx.app.getHttpServer())
      .get('/api/v1/admin/analytics/overview')
      .set('X-Debug-Token', 'admin-spec-token');
    // 테스트는 DB 없이 돈다 — 가드는 지났고 DB 가 없어서 503 이다.
    expect(res.status).toBe(503);
  });
});
