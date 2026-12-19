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
 * 관리 API 의 문. **DEBUG_TOKEN** 을 `X-Debug-Token` 헤더로 받는다.
 *
 * 관광지 관리 API([attraction-admin.controller.ts](../../modules/attraction/attraction-admin.controller.ts))
 * 와 같은 규칙이다 —
 *
 *   · 토큰이 비어 있으면 **404** 다. 토큰을 안 정한 서버에 관리 API 가 열려 있는 것보다
 *     없는 게 낫다. (SkillTokenGuard 는 비면 통과시키는데, 그건 카카오가 부르는 경로라서다.)
 *   · 비교는 시간이 일정하게 한다.
 */
@Injectable()
export class AdminTokenGuard implements CanActivate {
  constructor(@Inject(CONFIG) private readonly config: AppConfig) {}

  canActivate(context: ExecutionContext): boolean {
    const expected = this.config.debugToken;
    if (!expected) throw new NotFoundException();

    const got = context.switchToHttp().getRequest<Request>().header('x-debug-token');
    if (!got || !safeEqual(got, expected)) throw new UnauthorizedException();
    return true;
  }
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}
