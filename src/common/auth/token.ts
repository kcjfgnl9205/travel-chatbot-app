import { createHmac, timingSafeEqual } from 'node:crypto';

import { AppConfig } from '../../config/app.config';

/**
 * 관리 화면 로그인 토큰. **JWT(HS256)** 다 — 관리 화면 쪽 도구가 그대로 읽는 꼴이라서.
 *
 * 라이브러리를 들이지 않은 이유: 쓰는 건 HS256 서명·검증 하나뿐이고, 그 정도는 Node 의
 * crypto 로 몇 줄이다. 대신 **alg 를 헤더에서 믿지 않는다** — 늘 HS256 으로만 검증한다
 * ("alg: none" 으로 서명을 건너뛰는 고전적인 구멍이 그것이다).
 *
 * ⚠️ **권한(role)은 토큰에 넣지 않는다.** 권한은 DB 에서 손으로 바꾸는 값이라, 토큰에
 *    박으면 바꿔도 토큰이 살아 있는 동안(12시간) 옛 권한이 통한다. 토큰은 "누구인가"
 *    만 말하고, 무엇을 할 수 있는지는 요청마다 `accounts` 에서 읽는다.
 */
export interface TokenClaims {
  /** accounts.id */
  sub: string;
  /** 발급 시각 (초) */
  iat: number;
  /** 만료 시각 (초) */
  exp: number;
}

/**
 * 서명 키. AUTH_SECRET, 없으면 DEBUG_TOKEN 에서 파생한다. 둘 다 없으면 null — 로그인이
 * 꺼진다.
 *
 * 파생해도 권한이 새로 열리지 않는다 — DEBUG_TOKEN 을 아는 사람은 이미 관리 API 를 전부
 * 쓸 수 있다. 따로 정하지 않아도 로그인이 되게 하려는 것이다. 그대로 쓰지 않고 HMAC 으로
 * 거르는 건, 헤더로 오가는 비밀과 서명 키를 같은 바이트로 두지 않으려는 정도의 이유다.
 *
 * ⚠️ 그래서 **DEBUG_TOKEN 을 바꾸면 로그인이 전부 풀린다**(AUTH_SECRET 을 안 정했을 때).
 */
export function authSecretOf(config: Pick<AppConfig, 'authSecret' | 'debugToken'>): Buffer | null {
  if (config.authSecret) return Buffer.from(config.authSecret);
  if (config.debugToken) {
    return createHmac('sha256', config.debugToken).update('gajago-admin-auth-v1').digest();
  }
  return null;
}

export function signToken(secret: Buffer, sub: string, ttlMs: number, now = Date.now()): string {
  const iat = Math.floor(now / 1000);
  const claims: TokenClaims = { sub, iat, exp: iat + Math.floor(ttlMs / 1000) };
  const head = b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64(JSON.stringify(claims));
  return `${head}.${body}.${sign(secret, `${head}.${body}`)}`;
}

/** 서명이 맞고 만료 전이면 내용, 아니면 null. 어떤 이유로 틀렸는지는 밖에 알리지 않는다. */
export function verifyToken(secret: Buffer, token: string, now = Date.now()): TokenClaims | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [head, body, signature] = parts;

  const expected = Buffer.from(sign(secret, `${head}.${body}`));
  const got = Buffer.from(signature);
  if (expected.length !== got.length || !timingSafeEqual(expected, got)) return null;

  try {
    const claims = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as TokenClaims;
    if (typeof claims.sub !== 'string' || typeof claims.exp !== 'number') return null;
    if (claims.exp * 1000 <= now) return null;
    return claims;
  } catch {
    return null;
  }
}

function sign(secret: Buffer, data: string): string {
  return createHmac('sha256', secret).update(data).digest('base64url');
}

function b64(json: string): string {
  return Buffer.from(json).toString('base64url');
}
