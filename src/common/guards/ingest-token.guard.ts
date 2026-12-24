import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Request } from 'express';
import { timingSafeEqual } from 'node:crypto';

import { AppConfig, CONFIG } from '../../config/app.config';

/**
 * 항공권 가격 수집 API 의 문. `X-Ingest-Token: <FLIGHT_INGEST_TOKEN>`.
 *
 * ⚠️ **관리 API 와 토큰을 나눈 이유.** 이 값은 외부 수집 업체에 건넨다. `DEBUG_TOKEN` 을
 *    주면 `/api/v2/admin/*` 전체가 같이 열린다 — 장소를 지우고 사용자 기록을 읽는 길까지
 *    따라간다. 새 토큰이라야 새어도 이 두 경로만 닫으면 된다.
 *
 * ⚠️ **비어 있으면 404 다.** 401 이 아니다 — 401 은 "토큰만 알면 열린다" 를 알려준다
 *    (`admin-token.guard.ts` 와 같은 판단).
 */
@Injectable()
export class IngestTokenGuard implements CanActivate {
  constructor(@Inject(CONFIG) private readonly config: AppConfig) {}

  canActivate(context: ExecutionContext): boolean {
    const expected = this.config.flightIngestToken;
    if (!expected) throw new NotFoundException();

    const got = context.switchToHttp().getRequest<Request>().header('x-ingest-token') ?? '';
    if (!same(got, expected)) throw new UnauthorizedException('수집 토큰이 틀렸다');
    return true;
  }
}

/** 길이로도 값으로도 단서를 흘리지 않게 같은 길이로 맞춰 비교한다. */
function same(got: string, expected: string): boolean {
  const a = Buffer.from(got);
  const b = Buffer.from(expected);
  const padded = Buffer.alloc(b.length);
  a.copy(padded);
  return a.length === b.length && timingSafeEqual(padded, b);
}
