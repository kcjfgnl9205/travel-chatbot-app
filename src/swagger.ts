import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import { NextFunction, Request, Response } from 'express';

/**
 * 관리 API 의 보안 스키마 이름. 컨트롤러는 `@ApiSecurity(DEBUG_TOKEN_SCHEME)` 로 붙인다.
 *
 * 헤더 파라미터(`@ApiHeader`)로 두지 않는 이유 — 그러면 명세에서 **모든 요청의 인자**가
 * 되어, 명세로 클라이언트를 생성하는 쪽(관리 화면)이 부를 때마다 토큰을 넘겨야 한다.
 * 보안 스키마면 공통 설정 한 곳에서 붙인다.
 */
export const DEBUG_TOKEN_SCHEME = 'debug-token';

/**
 * 관리 화면 로그인 토큰(`POST /api/v1/auth/login`). 관리 API 는 이것과 debug-token 중
 * **아무거나 하나**로 열린다 — 명세에서 security 배열의 항목끼리는 "또는" 이다.
 */
export const BEARER_SCHEME = 'access-token';

/** 명세 문서. 테스트([admin-spec.spec.ts](../test/admin-spec.spec.ts))가 같은 것을 만든다. */
export function swaggerDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('travel-chatbot-app')
    .setDescription(
      '카카오톡 여행 챗봇 스킬 서버 (호텔 MVP).\n\n' +
        '`X-Skill-Token` 은 KAKAO_SKILL_TOKEN 을 설정한 경우에만 검증한다 — ' +
        '로컬에서는 비워두면 그냥 통과한다.\n\n' +
        '`/api/v1/admin/*` 는 **관리자(admin) 계정의 로그인 토큰**(`Authorization: Bearer`) ' +
        '이나 `X-Debug-Token`(DEBUG_TOKEN) 중 하나가 필요하다. 로그인은 `POST /api/v1/auth/login`, ' +
        '관리자 권한은 DB 의 `accounts.role` 이 정한다.',
    )
    .setVersion('0.1.0')
    .addApiKey({ type: 'apiKey', name: 'X-Skill-Token', in: 'header' }, 'X-Skill-Token')
    .addBearerAuth(
      { type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: 'POST /api/v1/auth/login 의 accessToken' },
      BEARER_SCHEME,
    )
    .addApiKey(
      { type: 'apiKey', name: 'X-Debug-Token', in: 'header', description: 'DEBUG_TOKEN' },
      DEBUG_TOKEN_SCHEME,
    )
    .build();
  return SwaggerModule.createDocument(app, config);
}

/**
 * Swagger.
 *
 * 로컬이든 운영이든 항상 켠다. 끄고 켜는 스위치를 두지 않는다 —
 * 운영 서버의 .env 는 저장소에 없어서, 환경변수로 잠가두면
 * 배포만으로는 /docs 를 되살릴 방법이 없다.
 *
 * ⚠️ **docs 경로 아래는 캐시하지 말라고 적는다.** `swagger-ui-init.js` 에 명세가 통째로
 *    들어 있는데, 확장자가 .js 라 Cloudflare 가 정적 파일로 보고 4시간 들고 있었다 —
 *    배포해도 화면에는 새 API 가 안 보였다. `no-store` 면 Cloudflare 도 브라우저도
 *    저장하지 않는다.
 */
export function setupSwagger(app: INestApplication): void {
  app.use('/docs', (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  SwaggerModule.setup('docs', app, swaggerDocument(app), {
    swaggerOptions: { persistAuthorization: true },
  });
}
