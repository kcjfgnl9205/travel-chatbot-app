import { Module } from '@nestjs/common';

import { V2AdminModule } from './admin/v2-admin.module';
import { V2KakaoModule } from './kakao/v2-kakao.module';
import { V2LinksModule } from './links/v2-links.module';

/**
 * v2 추천 서비스 (docs/v2/DESIGN.md). v1 과 같은 DB·같은 users 를 쓰고, 표는 `v2_*` 다.
 *
 *   POST /api/v2/kakao/router   카카오 스킬
 *   GET  /v2/r/{clickId}        링크 클릭 추적 + 애드픽 변환
 *   /api/v2/admin/*             관리 API
 */
@Module({ imports: [V2KakaoModule, V2LinksModule, V2AdminModule] })
export class V2Module {}
