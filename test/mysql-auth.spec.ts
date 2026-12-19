import { join } from 'node:path';

import { createConnection } from 'mysql2/promise';
import request from 'supertest';

import { runMigrations } from '../src/migrate';
import { MYSQL_POOL_DEFAULTS } from '../src/modules/database/mysql.service';
import { TestApp, createApp } from './helpers';

/**
 * 관리 화면 로그인을 **진짜 MySQL 과 HTTP 로** 끝까지 돌린다.
 *
 * 가입 → 로그인 → 관리 API 403 → DB 에서 admin 으로 → **다시 로그인 없이** 200.
 * 마지막 단계가 이 설계의 요점이다 — 권한을 토큰에 박았다면 여기서 403 이 난다.
 *
 * MYSQL_TEST_HOST 가 있을 때만 돈다. ⚠️ 테스트 DB 를 통째로 비운다.
 */
const HOST = process.env.MYSQL_TEST_HOST;
const suite = HOST ? describe : describe.skip;

suite('관리 화면 로그인 (MySQL·HTTP 통합)', () => {
  const database = `${process.env.MYSQL_TEST_DATABASE ?? 'gajago_test'}_auth`;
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

  beforeAll(async () => {
    sql = await conn();
    await sql.query(`DROP DATABASE IF EXISTS \`${database}\``);
    await sql.query(`CREATE DATABASE \`${database}\``);
    await sql.query(`USE \`${database}\``);
    await runMigrations(sql, join(__dirname, '../db/mysql'), { log: () => undefined, warn: () => undefined });

    // test/setup.ts 가 DB 를 꺼두므로 이 파일에서만 켠다.
    Object.assign(process.env, {
      MYSQL_HOST: HOST,
      MYSQL_PORT: process.env.MYSQL_TEST_PORT ?? '3306',
      MYSQL_USER: process.env.MYSQL_TEST_USER ?? 'root',
      MYSQL_PASSWORD: process.env.MYSQL_TEST_PASSWORD ?? '',
      MYSQL_DATABASE: database,
      DEBUG_TOKEN: 'dbg-token',
      AUTH_SECRET: '',
    });
    ctx = await createApp();
  });

  afterAll(async () => {
    await ctx?.app.close();
    await sql?.end();
    process.env = saved;
  });

  const http = () => request(ctx.app.getHttpServer());
  const creds = { email: 'Boss@Example.com', password: 'correct horse battery' };

  it('가입 → 로그인 → 403 → DB 에서 admin → 다시 로그인 없이 200', async () => {
    const signup = await http().post('/api/v1/auth/signup').send(creds);
    expect(signup.status).toBe(201);
    expect(signup.body).toMatchObject({ email: 'boss@example.com', role: 'user' });

    expect((await http().post('/api/v1/auth/signup').send(creds)).status).toBe(409);

    const login = await http().post('/api/v1/auth/login').send(creds);
    expect(login.status).toBe(200);
    const auth = { Authorization: `Bearer ${login.body.accessToken}` };

    const me = await http().get('/api/v1/auth/me').set(auth);
    expect(me.body).toMatchObject({ email: 'boss@example.com', role: 'user' });
    expect(me.body.lastLoginAt).toEqual(expect.any(String));

    expect((await http().get('/api/v1/admin/analytics/overview').set(auth)).status).toBe(403);

    await sql.query("UPDATE accounts SET role = 'admin' WHERE email = 'boss@example.com'");
    const allowed = await http().get('/api/v1/admin/analytics/overview').set(auth);
    expect(allowed.status).toBe(200);
    expect(allowed.body.messages.total).toBe(0);

    // 내리면 바로 막힌다.
    await sql.query("UPDATE accounts SET role = 'user' WHERE email = 'boss@example.com'");
    expect((await http().get('/api/v1/admin/analytics/overview').set(auth)).status).toBe(403);
  });

  it('틀린 비밀번호는 401, X-Debug-Token 은 그대로 된다', async () => {
    const wrong = await http().post('/api/v1/auth/login').send({ ...creds, password: 'wrong password' });
    expect(wrong.status).toBe(401);
    const debug = await http().get('/api/v1/admin/analytics/overview').set('X-Debug-Token', 'dbg-token');
    expect(debug.status).toBe(200);
  });

  it('초기화(reset)는 계정을 지우지 않는다', async () => {
    const preview = await http().get('/api/v1/admin/reset').set('X-Debug-Token', 'dbg-token');
    expect(preview.body.preserves.accounts).toBe(1);
    expect(preview.body.clears.accounts).toBeUndefined();
  });
});
