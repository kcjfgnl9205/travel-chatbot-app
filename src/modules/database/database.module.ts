import { Global, Module } from '@nestjs/common';

import { MemoryStoreService } from './memory-store.service';
import { AccountsRepository } from './repositories/accounts.repository';
import { AnalyticsRepository } from './repositories/analytics.repository';
import { AffiliateLinksRepository } from './repositories/affiliate-links.repository';
import { AttractionsRepository } from './repositories/attractions.repository';
import { BotMessagesRepository } from './repositories/bot-messages.repository';
import { MaintenanceRepository } from './repositories/maintenance.repository';
import { MessagesRepository } from './repositories/messages.repository';
import {
  RecommendationItemsRepository,
  RecommendationsRepository,
} from './repositories/recommendations.repository';
import { IntentCacheRepository } from './repositories/intent-cache.repository';
import {
  PlaceAliasesRepository,
  PlacesRepository,
} from './repositories/places.repository';
import { SearchResultsRepository } from './repositories/search-results.repository';
import { UsersRepository } from './repositories/users.repository';
import { MysqlService } from './mysql.service';

const PROVIDERS = [
  MysqlService,
  MemoryStoreService,
  UsersRepository,
  MessagesRepository,
  RecommendationsRepository,
  RecommendationItemsRepository,
  AccountsRepository,
  AffiliateLinksRepository,
  AnalyticsRepository,
  AttractionsRepository,
  BotMessagesRepository,
  PlacesRepository,
  PlaceAliasesRepository,
  SearchResultsRepository,
  IntentCacheRepository,
  MaintenanceRepository,
];

/**
 * DB 접근 계층. 여러 도메인이 같은 레포지토리를 쓰므로 전역으로 둔다.
 * 모든 레포지토리는 실패해도 예외를 올리지 않고 null 을 돌려준다.
 */
@Global()
@Module({ providers: PROVIDERS, exports: PROVIDERS })
export class DatabaseModule {}
