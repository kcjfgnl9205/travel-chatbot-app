import { Module } from '@nestjs/common';

import { OpenAiModule } from '../openai/openai.module';
import { V2CrudRepository } from './admin/crud.repository';
import { V2EmbeddingService } from './ai/embedding.service';
import { V2KakaoLocalService } from './ai/kakao-local.service';
import { V2PlaceFillService } from './ai/place-fill.service';
import { V2PlaceImageService } from './ai/place-image.service';
import { V2QueryAnalyzerService } from './ai/query-analyzer.service';
import { V2ChatRepository } from './db/chat.repository';
import { V2FillRepository } from './db/fill.repository';
import { V2FlightsRepository } from './db/flights.repository';
import { V2OutboundLinksRepository } from './db/links.repository';
import { V2PlacesRepository } from './db/places.repository';
import { V2Db } from './db/v2-db.service';
import { V2AnswerService } from './kakao/answer.service';
import { V2FlightService } from './recommend/flight.service';
import { V2MetaService } from './recommend/meta.service';
import { V2PlaceSearchService } from './recommend/place-search.service';

const PROVIDERS = [
  V2Db,
  V2CrudRepository,
  V2PlacesRepository,
  V2FillRepository,
  V2ChatRepository,
  V2FlightsRepository,
  V2OutboundLinksRepository,
  V2MetaService,
  V2EmbeddingService,
  V2KakaoLocalService,
  V2PlaceImageService,
  V2PlaceFillService,
  V2QueryAnalyzerService,
  V2PlaceSearchService,
  V2FlightService,
  V2AnswerService,
];

/**
 * v2 공용 부품: DB 접근, 기준 목록, 질의 분석, 임베딩, 추천.
 * 진입점(카카오·관리·리다이렉트) 모듈이 이것을 가져다 쓴다.
 */
@Module({ imports: [OpenAiModule], providers: PROVIDERS, exports: PROVIDERS })
export class V2CoreModule {}
