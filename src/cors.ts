import { INestApplication } from '@nestjs/common';

/**
 * 브라우저에서 이 서버를 직접 부를 수 있는 곳. **관리 화면만**이다.
 *
 * 카카오 스킬·리다이렉트는 서버끼리 부르거나 링크로 여는 것이라 CORS 와 상관없다.
 *
 * localhost 를 운영에도 열어둔 이유: 관리 화면 개발자가 로컬에서 운영 API 를 붙여 본다.
 * 위험이 크지 않은 건 **인증이 쿠키가 아니라 Bearer 헤더**라서다 — 다른 사이트가
 * 브라우저에 남은 로그인을 몰래 실어 보낼 수 없고, 토큰은 그 화면이 직접 붙여야 한다.
 * ⚠️ 그래서 credentials 는 켜지 않는다. 쿠키 인증으로 바꾸는 날 이 목록을 다시 본다.
 */
export const ALLOWED_ORIGINS = ['https://bot-admin.puzmu.com', 'http://localhost:5173'];

export function setupCors(app: INestApplication): void {
  app.enableCors({ origin: ALLOWED_ORIGINS });
}
