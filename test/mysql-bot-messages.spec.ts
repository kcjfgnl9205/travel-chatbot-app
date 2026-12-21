import { join } from 'node:path';

import { createConnection } from 'mysql2/promise';
import request from 'supertest';

import { runMigrations } from '../src/migrate';
import { setMessageOverrides } from '../src/modules/bot-messages/catalog';
import { MYSQL_POOL_DEFAULTS } from '../src/modules/database/mysql.service';
import * as cards from '../src/modules/kakao/cards';
import { TestApp, createApp } from './helpers';

/**
 * 봇 문구 관리를 **진짜 MySQL 과 HTTP 로** 끝까지 돌린다.
 *
 * 고치기 → 카드에 바로 반영 → 누가 고쳤나 기록 → 되돌리기. 다른 서버가 DB 를 고친 경우도.
 *
 * MYSQL_TEST_HOST 가 있을 때만 돈다. ⚠️ 테스트 DB 를 통째로 비운다.
 */
const HOST = process.env.MYSQL_TEST_HOST;
const suite = HOST ? describe : describe.skip;

suite('봇 문구 관리 (MySQL·HTTP 통합)', () => {
  const database = `${process.env.MYSQL_TEST_DATABASE ?? 'gajago_test'}_bot_messages`;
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
  let bearer: Record<string, string>;
  const debug = { 'X-Debug-Token': 'dbg-token' };
  const meta = { kind: 'hotel' as const, placeName: '오사카', placeSlug: 'osaka', placeKind: 'city' as const };
  const started = () => (cards.searchStartedText(meta, null) as any).template.outputs[0].simpleText.text;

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
      AUTH_SECRET: '',
    });
    ctx = await createApp();

    const creds = { email: 'editor@example.com', password: 'correct horse battery' };
    await http().post('/api/v1/auth/signup').send(creds);
    await sql.query("UPDATE accounts SET role = 'admin' WHERE email = 'editor@example.com'");
    const login = await http().post('/api/v1/auth/login').send(creds);
    bearer = { Authorization: `Bearer ${login.body.accessToken}` };
  });

  afterAll(async () => {
    setMessageOverrides([]);
    await ctx?.app.close();
    await sql?.end();
    process.env = saved;
  });

  const http = () => request(ctx.app.getHttpServer());
  const item = async (key: string) =>
    (await http().get('/api/v1/admin/messages').set(debug)).body.items.find((m: any) => m.key === key);

  it('목록 — 전부 기본 문구이고, 편집 화면에 필요한 것이 다 온다', async () => {
    const res = await http().get('/api/v1/admin/messages').set(bearer);
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(25);
    expect(res.body.items.every((m: any) => !m.customized)).toBe(true);
    expect(res.body.items.find((m: any) => m.key === 'search.busy')).toMatchObject({
      group: '검색 상황',
      label: '이미 찾는 중',
      format: '말풍선',
      maxLength: 1000,
      required: [['대상', '대상을'], ['예문']],
      customized: false,
      updatedBy: null,
      preview: '서울→오사카 항공권 정보를 이미 찾고 있어요.\n잠시 후 ‘서울에서 오사카 항공권’라고 다시 말씀해 주세요.',
    });
    expect((await http().get('/api/v1/admin/messages')).status).toBe(401);
  });

  it('틀린 문구는 400 과 이유, 없는 키는 404 — 아무것도 저장되지 않는다', async () => {
    const bad = await http().patch('/api/v1/admin/messages/search.started').set(bearer).send({ text: '{장소} 찾는 중' });
    expect(bad.status).toBe(400);
    expect(bad.body.message).toEqual([
      '쓸 수 없는 빈칸: {장소} (쓸 수 있는 것: {대상}, {대상을})',
      '꼭 들어가야 하는 빈칸이 빠졌다: {대상} 또는 {대상을}',
    ]);
    expect((await http().patch('/api/v1/admin/messages/search.started').set(bearer).send({})).status).toBe(400);
    expect((await http().patch('/api/v1/admin/messages/nope').set(bearer).send({ text: 'x' })).status).toBe(404);
    const [rows]: any = await sql.query('SELECT COUNT(*) AS n FROM bot_messages');
    expect(rows[0].n).toBe(0);
  });

  it('미리보기는 저장하지 않는다', async () => {
    const res = await http()
      .post('/api/v1/admin/messages/search.started/preview')
      .set(bearer)
      .send({ text: '{대상을} 찾는 중이에요!' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ preview: '서울→오사카 항공권을 찾는 중이에요!', length: 20, maxLength: 1000 });
    expect((await item('search.started')).customized).toBe(false);
  });

  it('고치면 카드에 바로 쓰이고, 누가 언제 고쳤는지 남는다', async () => {
    const res = await http()
      .patch('/api/v1/admin/messages/search.started')
      .set(bearer)
      .send({ text: '잠깐만요! {대상을} 찾는 중 🔎\r\n' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      text: '잠깐만요! {대상을} 찾는 중 🔎',
      customized: true,
      updatedBy: 'editor@example.com',
      preview: '잠깐만요! 서울→오사카 항공권을 찾는 중 🔎',
    });
    expect(res.body.updatedAt).toEqual(expect.any(String));
    expect(started()).toBe('잠깐만요! 오사카 호텔을 찾는 중 🔎');

    // X-Debug-Token 으로 고치면 그렇게 남는다.
    const byScript = await http().patch('/api/v1/admin/messages/slow').set(debug).send({ text: '조금만 기다려 주세요.' });
    expect(byScript.body.updatedBy).toBe('X-Debug-Token');
  });

  it('기본 문구와 똑같이 저장하면 "고친 것" 으로 남지 않는다', async () => {
    const original = (await item('slow')).defaultText;
    const res = await http().patch('/api/v1/admin/messages/slow').set(bearer).send({ text: original });
    expect(res.body).toMatchObject({ customized: false, updatedBy: null });
    const [rows]: any = await sql.query("SELECT COUNT(*) AS n FROM bot_messages WHERE message_key = 'slow'");
    expect(rows[0].n).toBe(0);
  });

  it('되돌리면 기본 문구로. 고친 적 없는 문구를 되돌려도 성공이다', async () => {
    const res = await http().delete('/api/v1/admin/messages/search.started').set(bearer);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ customized: false, text: res.body.defaultText });
    expect(started()).toBe('오사카 호텔을 찾고 있어요.\n정리가 끝나면 바로 보여드릴게요. 잠시 뒤 다시 말씀해 주세요.');
    expect((await http().delete('/api/v1/admin/messages/search.failed').set(bearer)).status).toBe(200);
  });

  it('다른 서버가 DB 를 고친 것도 목록을 열면 보이고 카드에 쓰인다. 틀린 행은 무시한다', async () => {
    await sql.query(
      `INSERT INTO bot_messages (message_key, text, updated_by) VALUES
        ('search.started', '다른 서버: {대상} 검색 중', 'other@example.com'),
        ('search.failed', '대상 없는 틀린 문구', 'other@example.com')`,
    );
    const started_ = await item('search.started');
    expect(started_).toMatchObject({ customized: true, updatedBy: 'other@example.com' });
    expect(started()).toBe('다른 서버: 오사카 호텔 검색 중');
    expect((await item('search.failed')).customized).toBe(false);
  });

  it('초기화(reset)는 고친 문구를 지우지 않는다', async () => {
    const preview = await http().get('/api/v1/admin/reset').set(debug);
    expect(preview.body.preserves.bot_messages).toBe(2);
    expect(preview.body.clears.bot_messages).toBeUndefined();
  });
});
