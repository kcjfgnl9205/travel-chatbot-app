import { Module } from '@nestjs/common';

import { AnalyticsModule } from './modules/admin/analytics.module';
import { PlacesAdminModule } from './modules/admin/places-admin.module';
import { UsersAdminModule } from './modules/admin/users-admin.module';
import { AuthModule } from './modules/auth/auth.module';
import { BotMessagesModule } from './modules/bot-messages/bot-messages.module';
import { AppConfigModule } from './config/config.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { DatabaseModule } from './modules/database/database.module';
import { DebugModule } from './modules/debug/debug.module';
import { HealthModule } from './modules/health/health.module';
import { KakaoModule } from './modules/kakao/kakao.module';
import { MaintenanceModule } from './modules/maintenance/maintenance.module';
import { RedirectModule } from './modules/redirect/redirect.module';
import { V2Module } from './modules/v2/v2.module';

/**
 * 최상위 루트 모듈.
 *
 * AppConfigModule 과 DatabaseModule 은 @Global 이라 하위 모듈이 따로 import 하지 않는다.
 * 나머지는 진입점(controller)을 가진 모듈만 여기에 올린다.
 */
@Module({
  imports: [
    AppConfigModule,
    DatabaseModule,
    KakaoModule,
    DebugModule,
    CatalogModule,
    MaintenanceModule,
    RedirectModule,
    HealthModule,
    AnalyticsModule,
    PlacesAdminModule,
    UsersAdminModule,
    BotMessagesModule,
    AuthModule,
    V2Module,
  ],
})
export class AppModule {}
