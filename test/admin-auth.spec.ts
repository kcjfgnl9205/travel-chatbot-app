import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';

import { hashPassword, verifyPassword } from '../src/common/auth/password';
import { authSecretOf, signToken, verifyToken } from '../src/common/auth/token';
import { AdminTokenGuard } from '../src/common/guards/admin-token.guard';
import { AccountRow } from '../src/modules/database/repositories/accounts.repository';
import { AttemptLimiter } from '../src/modules/auth/attempt-limiter';
import { AuthController } from '../src/modules/auth/auth.controller';

/**
 * 관리 화면 로그인 — 토큰·비밀번호·문(가드)·가입/로그인.
 * DB 는 가짜다. 진짜 MySQL 에서의 흐름은 mysql-auth.spec.ts.
 */
const SECRET = Buffer.from('test-secret');
const HOUR = 3600 * 1000;

describe('토큰', () => {
  it('서명한 것만 통과하고, 만료되면 안 된다', () => {
    const now = Date.UTC(2026, 11, 19);
    const token = signToken(SECRET, 'acc-1', HOUR, now);
    expect(verifyToken(SECRET, token, now)?.sub).toBe('acc-1');
    expect(verifyToken(SECRET, token, now + HOUR)).toBeNull();
    expect(verifyToken(Buffer.from('other'), token, now)).toBeNull();
  });

  it('내용을 바꾸면 서명이 안 맞는다 (남의 계정 id 로 바꿔치기)', () => {
    const token = signToken(SECRET, 'acc-1', HOUR);
    const [head, , sig] = token.split('.');
    const forged = Buffer.from(JSON.stringify({ sub: 'admin', iat: 0, exp: 9e9 })).toString('base64url');
    expect(verifyToken(SECRET, `${head}.${forged}.${sig}`)).toBeNull();
  });

  it('alg: none 으로 서명을 건너뛰지 못한다', () => {
    const head = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const body = Buffer.from(JSON.stringify({ sub: 'admin', iat: 0, exp: 9e9 })).toString('base64url');
    expect(verifyToken(SECRET, `${head}.${body}.`)).toBeNull();
  });

  it('서명 키: AUTH_SECRET → 없으면 DEBUG_TOKEN 에서 파생 → 둘 다 없으면 꺼진다', () => {
    expect(authSecretOf({ authSecret: 'a', debugToken: 'd' })).toEqual(Buffer.from('a'));
    const derived = authSecretOf({ authSecret: '', debugToken: 'd' });
    expect(derived).not.toBeNull();
    expect(derived).not.toEqual(Buffer.from('d'));
    expect(authSecretOf({ authSecret: '', debugToken: '' })).toBeNull();
  });
});

describe('비밀번호', () => {
  it('맞는 것만 통과하고, 같은 비밀번호도 해시는 매번 다르다', async () => {
    const a = await hashPassword('correct horse');
    const b = await hashPassword('correct horse');
    expect(a).not.toBe(b);
    expect(a.startsWith('scrypt$')).toBe(true);
    expect(await verifyPassword('correct horse', a)).toBe(true);
    expect(await verifyPassword('wrong horse', a)).toBe(false);
    expect(await verifyPassword('correct horse', 'garbage')).toBe(false);
  });
});

describe('시도 제한', () => {
  it('한도를 넘으면 막고, 창이 지나면 풀린다', () => {
    const limiter = new AttemptLimiter(3, 1000);
    for (let i = 0; i < 3; i++) limiter.hit('ip', 0);
    expect(limiter.blockedFor('ip', 10)).toBe(1);
    expect(limiter.blockedFor('other', 10)).toBe(0);
    expect(limiter.blockedFor('ip', 1000)).toBe(0);
  });

  it('키가 끝없이 쌓이지 않는다', () => {
    const limiter = new AttemptLimiter(3, 1000, 5);
    for (let i = 0; i < 50; i++) limiter.hit(`ip-${i}`, 0);
    expect((limiter as any).hits.size).toBeLessThanOrEqual(5);
  });
});

// ------------------------------------------------------------ 가짜 계정 저장소
function fakeAccounts(rows: AccountRow[] = [], down = false) {
  return {
    rows,
    create: async (email: string, password_hash: string) => {
      if (down) return null;
      if (rows.some((r) => r.email === email)) return 'duplicate' as const;
      const row: AccountRow = {
        id: `acc-${rows.length + 1}`,
        email,
        password_hash,
        role: 'user',
        created_at: '2026-12-19T00:00:00.000Z',
        last_login_at: null,
      };
      rows.push(row);
      return row;
    },
    findByEmail: async (email: string) => (down ? null : rows.find((r) => r.email === email)),
    findById: async (id: string) => (down ? null : rows.find((r) => r.id === id)),
    touchLogin: async () => undefined,
  };
}

const CONFIG = { authSecret: 'test-secret', debugToken: 'dbg', authTokenTtlMs: HOUR };
const req = (headers: Record<string, string> = {}) =>
  ({ header: (n: string) => headers[n.toLowerCase()], ip: '10.0.0.1' }) as any;

describe('관리 API 의 문', () => {
  const ctx = (headers: Record<string, string>) =>
    ({ switchToHttp: () => ({ getRequest: () => req(headers) }) }) as never;
  const account = (role: 'user' | 'admin'): AccountRow => ({
    id: `acc-${role}`,
    email: `${role}@x.com`,
    password_hash: '',
    role,
    created_at: '',
    last_login_at: null,
  });
  const guard = (config = CONFIG, down = false) =>
    new AdminTokenGuard(config as never, fakeAccounts([account('user'), account('admin')], down) as never);
  const bearer = (sub: string) => ({ authorization: `Bearer ${signToken(SECRET, sub, HOUR)}` });

  it('관리자 계정의 로그인 토큰이면 통과', async () => {
    await expect(guard().canActivate(ctx(bearer('acc-admin')))).resolves.toBe(true);
  });

  it('일반 계정은 403 — 다시 로그인해도 소용없다', async () => {
    await expect(guard().canActivate(ctx(bearer('acc-user')))).rejects.toThrow(ForbiddenException);
  });

  it('틀렸거나 만료된 토큰, 지워진 계정은 401', async () => {
    await expect(guard().canActivate(ctx({ authorization: 'Bearer nope' }))).rejects.toThrow(UnauthorizedException);
    const expired = signToken(SECRET, 'acc-admin', HOUR, Date.now() - 2 * HOUR);
    await expect(guard().canActivate(ctx({ authorization: `Bearer ${expired}` }))).rejects.toThrow(UnauthorizedException);
    await expect(guard().canActivate(ctx(bearer('acc-gone')))).rejects.toThrow(UnauthorizedException);
  });

  it('권한을 DB 에서 못 읽으면 503 (통과시키지 않는다)', async () => {
    await expect(guard(CONFIG, true).canActivate(ctx(bearer('acc-admin')))).rejects.toThrow(ServiceUnavailableException);
  });

  it('X-Debug-Token 도 계속 된다', async () => {
    await expect(guard().canActivate(ctx({ 'x-debug-token': 'dbg' }))).resolves.toBe(true);
    await expect(guard().canActivate(ctx({ 'x-debug-token': 'dbG' }))).rejects.toThrow(UnauthorizedException);
    await expect(guard().canActivate(ctx({}))).rejects.toThrow(UnauthorizedException);
  });

  it('DEBUG_TOKEN 이 비어 있으면 X-Debug-Token 으로는 못 연다 (빈 값끼리 같다고 보지 않는다)', async () => {
    const g = guard({ ...CONFIG, debugToken: '' });
    await expect(g.canActivate(ctx({ 'x-debug-token': '' }))).rejects.toThrow(UnauthorizedException);
  });

  it('서명 키도 DEBUG_TOKEN 도 없는 서버는 404', async () => {
    const g = guard({ authSecret: '', debugToken: '', authTokenTtlMs: HOUR });
    await expect(g.canActivate(ctx(bearer('acc-admin')))).rejects.toThrow(NotFoundException);
  });
});

describe('가입·로그인', () => {
  const build = (rows: AccountRow[] = [], down = false) => {
    const accounts = fakeAccounts(rows, down);
    return { accounts, auth: new AuthController(CONFIG as never, accounts as never) };
  };
  const body = (email: string, password = 'correct horse') => ({ email, password });

  it('가입하면 일반 계정이다. 이메일은 소문자로 저장', async () => {
    const { auth } = build();
    const res = await auth.signup(body('  Admin@Example.com '), req());
    expect(res).toMatchObject({ email: 'admin@example.com', role: 'user' });
  });

  it('이메일 꼴·비밀번호 길이를 검사하고, 중복은 409', async () => {
    const { auth } = build();
    await expect(auth.signup(body('not-an-email'), req())).rejects.toThrow(BadRequestException);
    await expect(auth.signup(body('a@b.com', 'short'), req())).rejects.toThrow(BadRequestException);
    await expect(auth.signup({} as never, req())).rejects.toThrow(BadRequestException);
    await auth.signup(body('a@b.com'), req());
    await expect(auth.signup(body('A@B.com'), req({ 'x-real-ip': '1.1.1.1' }))).rejects.toThrow(ConflictException);
  });

  it('로그인하면 토큰을 주고, /me 가 그 계정을 돌려준다', async () => {
    const { auth } = build();
    await auth.signup(body('a@b.com'), req());
    const res = await auth.login(body('A@b.com'), req());
    expect(res.tokenType).toBe('Bearer');
    expect(res.expiresIn).toBe(3600);
    expect(res.account.role).toBe('user');
    const me = await auth.me(req({ authorization: `Bearer ${res.accessToken}` }));
    expect(me.email).toBe('a@b.com');
    await expect(auth.me(req())).rejects.toThrow(UnauthorizedException);
  });

  it('없는 이메일과 틀린 비밀번호는 같은 401 이다 — 가입 여부가 새지 않게', async () => {
    const { auth } = build();
    await auth.signup(body('a@b.com'), req());
    const wrong = await auth.login(body('a@b.com', 'wrong password'), req()).catch((e) => e);
    const none = await auth.login(body('no@b.com'), req()).catch((e) => e);
    expect(wrong).toBeInstanceOf(UnauthorizedException);
    expect(none).toBeInstanceOf(UnauthorizedException);
    expect(wrong.message).toBe(none.message);
  });

  it('같은 IP 에서 10번 틀리면 429 — 맞는 비밀번호도 잠시 막힌다', async () => {
    const { auth } = build();
    await auth.signup(body('a@b.com'), req());
    const from = req({ 'cf-connecting-ip': '9.9.9.9' });
    for (let i = 0; i < 10; i++) await auth.login(body('a@b.com', 'wrong password'), from).catch(() => undefined);
    const blocked = await auth.login(body('a@b.com'), from).catch((e) => e);
    expect(blocked).toBeInstanceOf(HttpException);
    expect(blocked.getStatus()).toBe(429);
    // 다른 IP 는 상관없다.
    await expect(auth.login(body('a@b.com'), req({ 'cf-connecting-ip': '8.8.8.8' }))).resolves.toBeTruthy();
  });

  it('DB 를 못 쓰면 503, 서명 키가 없으면 404', async () => {
    await expect(build([], true).auth.signup(body('a@b.com'), req())).rejects.toThrow(ServiceUnavailableException);
    const off = new AuthController({ authSecret: '', debugToken: '', authTokenTtlMs: HOUR } as never, fakeAccounts() as never);
    await expect(off.login(body('a@b.com'), req())).rejects.toThrow(NotFoundException);
  });
});
