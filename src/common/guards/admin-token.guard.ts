import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { Request } from 'express';
import { timingSafeEqual } from 'node:crypto';

import { AppConfig, CONFIG } from '../../config/app.config';
import { AccountsRepository } from '../../modules/database/repositories/accounts.repository';
import { authSecretOf, verifyToken } from '../auth/token';

/**
 * 관리 API 의 문. 둘 중 하나로 연다 —
 *
 *   · `Authorization: Bearer <accessToken>` — 관리 화면. `POST /api/v1/auth/login` 이 준다.
 *     **그 계정의 role 이 admin 이어야 한다.** 일반(user)이면 403.
 *   · `X-Debug-Token: <DEBUG_TOKEN>` — 서버 스크립트·Swagger. 예전부터 쓰던 길이다.
 *
 * ⚠️ **권한은 요청마다 DB 에서 읽는다.** 토큰에 박지 않는다(auth/token.ts). DB 에서
 *    admin 을 user 로 내리면 다음 요청부터 바로 403 이다.
 *
 * ⚠️ **둘 다 정해지지 않은 서버(DEBUG_TOKEN·AUTH_SECRET 모두 비어 있음)는 404 다.**
 *    관리 API 가 열려 있는 것보다 없는 게 낫다.
 *
 * 응답 코드:
 *   401 자격이 없다·틀렸다·만료됐다 → 다시 로그인
 *   403 로그인은 됐는데 관리자가 아니다 → 다시 로그인해도 소용없다
 *   503 DB 를 못 읽어 권한을 확인할 수 없다
 */
@Injectable()
export class AdminTokenGuard implements CanActivate {
  constructor(
    @Inject(CONFIG) private readonly config: AppConfig,
    private readonly accounts: AccountsRepository,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const secret = authSecretOf(this.config);
    const debugToken = this.config.debugToken;
    if (!secret && !debugToken) throw new NotFoundException();

    const req = context.switchToHttp().getRequest<Request>();
    const bearer = bearerOf(req);
    if (bearer) {
      const claims = secret ? verifyToken(secret, bearer) : null;
      if (!claims) throw new UnauthorizedException('토큰이 틀렸거나 만료됐다. 다시 로그인한다');

      const account = await this.accounts.findById(claims.sub);
      if (account === null) throw new ServiceUnavailableException('DB 를 쓸 수 없다');
      // 지워진 계정은 403 이 아니라 401 이다 — 그 토큰은 이제 누구도 가리키지 않는다.
      if (!account) throw new UnauthorizedException('없는 계정이다. 다시 로그인한다');
      if (account.role !== 'admin') throw new ForbiddenException('관리자 권한이 없다');
      (req as AdminRequest).adminActor = account.email;
      return true;
    }

    const got = req.header('x-debug-token');
    if (debugToken && got && safeEqual(got, debugToken)) {
      (req as AdminRequest).adminActor = DEBUG_ACTOR;
      return true;
    }
    throw new UnauthorizedException();
  }
}

/** 가드를 통과한 요청. 누가 고쳤는지 남길 때 쓴다 (`bot_messages.updated_by`). */
export type AdminRequest = Request & { adminActor?: string };

/** X-Debug-Token 으로 들어온 요청의 이름. 사람이 아니라 서버 스크립트·Swagger 다. */
export const DEBUG_ACTOR = 'X-Debug-Token';

/** 이 요청을 보낸 관리자 (계정 이메일, 또는 X-Debug-Token). */
export function adminActorOf(req: Request): string | null {
  return (req as AdminRequest).adminActor ?? null;
}

/** `Authorization: Bearer xxx` → xxx. 다른 꼴이면 null. */
export function bearerOf(req: Pick<Request, 'header'>): string | null {
  const raw = req.header('authorization') ?? '';
  const m = /^Bearer\s+(\S+)$/i.exec(raw.trim());
  return m ? m[1] : null;
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}
