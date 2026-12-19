import { Module } from '@nestjs/common';

import { AnalyticsController } from './analytics.controller';

/**
 * 관리 화면 통계. **읽기만 한다** — 챗봇 응답 경로와 아무것도 나누지 않는다.
 *
 * `AnalyticsRepository` 는 DatabaseModule 이 @Global 로 내보낸다.
 */
@Module({ controllers: [AnalyticsController] })
export class AnalyticsModule {}
