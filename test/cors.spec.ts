import request from 'supertest';

import { setupCors } from '../src/cors';
import { TestApp, createApp } from './helpers';

/**
 * 관리 화면(bot-admin.puzmu.com)과 그 로컬 개발 서버만 브라우저에서 부를 수 있다.
 * 관리 화면은 토큰을 Authorization 헤더로 보내므로 **preflight(OPTIONS)가 먼저 온다** —
 * 그게 통과해야 실제 요청이 나간다.
 */
describe('CORS', () => {
  let ctx: TestApp;

  beforeAll(async () => {
    ctx = await createApp(setupCors);
  });
  afterAll(() => ctx.app.close());

  const preflight = (origin: string) =>
    request(ctx.app.getHttpServer())
      .options('/api/v1/admin/analytics/overview')
      .set('Origin', origin)
      .set('Access-Control-Request-Method', 'GET')
      .set('Access-Control-Request-Headers', 'authorization');

  it.each(['https://bot-admin.puzmu.com', 'http://localhost:5173'])('%s 는 열린다', async (origin) => {
    const res = await preflight(origin);
    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe(origin);
    expect(res.headers['access-control-allow-headers']).toMatch(/authorization/i);
  });

  it('사전 확인 결과를 하루 기억하게 한다 — 요청마다 OPTIONS 가 붙지 않게', async () => {
    const res = await preflight('https://bot-admin.puzmu.com');
    expect(res.headers['access-control-max-age']).toBe('86400');
  });

  it('다른 곳은 허용 헤더가 안 붙는다 (브라우저가 막는다)', async () => {
    const res = await preflight('https://evil.example.com');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('쿠키를 실어 보내는 요청은 허용하지 않는다', async () => {
    const res = await preflight('https://bot-admin.puzmu.com');
    expect(res.headers['access-control-allow-credentials']).toBeUndefined();
  });
});
