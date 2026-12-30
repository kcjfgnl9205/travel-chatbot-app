import { Module } from '@nestjs/common';

import { R2Storage } from '../../../common/storage/r2-storage';
import { OpenAiModule } from '../../openai/openai.module';
import { V2PlaceEnrichService } from '../ai/place-enrich.service';
import { V2PlaceRankService } from '../ai/place-rank.service';
import { V2CoreModule } from '../v2-core.module';
import { crudController } from './crud.controller';
import { V2FlightCountriesAdminController } from './flight-admin.controller';
import { V2PlacesAdminController, V2RegionTagsAdminController } from './places-admin.controller';
import { RESOURCES, TEST_RUNS, TEST_SESSIONS } from './resources';
import { V2TestRunsAdminController } from './test-runs.controller';
import { V2TestRunsService } from './test-runs.service';
import { V2TestRunsRepository } from '../db/test-runs.repository';

/**
 * v2 관리 API (`/api/v2/admin/*`). 화면은 따로 있다 (bot-admin).
 *
 * ⚠️ 장소 컨트롤러를 **먼저** 둔다. `/regions/:id/tags` 가 일반 표의 `/regions/:id` 보다
 *    먼저 잡혀야 한다 (Nest 는 등록 순서대로 경로를 맞춘다).
 */
@Module({
  imports: [V2CoreModule, OpenAiModule],
  controllers: [
    V2PlacesAdminController,
    V2RegionTagsAdminController,
    V2TestRunsAdminController,
    V2FlightCountriesAdminController,
    ...[...RESOURCES, TEST_SESSIONS, TEST_RUNS].map(crudController),
  ],
  providers: [V2PlaceEnrichService, V2PlaceRankService, V2TestRunsService, V2TestRunsRepository, R2Storage],
})
export class V2AdminModule {}
