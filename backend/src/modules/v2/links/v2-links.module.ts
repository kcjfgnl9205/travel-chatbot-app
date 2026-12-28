import { Module } from '@nestjs/common';

import { AppConfig, CONFIG } from '../../../config/app.config';
import { AdpickModule } from '../../adpick/adpick.module';
import { AdpickService } from '../../adpick/adpick.service';
import { AffiliateService } from '../../affiliate/affiliate.service';
import { AffiliateLinksRepository } from '../../database/repositories/affiliate-links.repository';
import { V2AffiliateLinksRepository } from '../db/links.repository';
import { V2CoreModule } from '../v2-core.module';
import { V2OutboundLinkService } from './outbound-link.service';
import { V2PhotoCreditsController } from './photo-credits.controller';
import { V2RedirectController } from './redirect.controller';
import { V2_AFFILIATE } from './v2-links.tokens';

/**
 * v2 제휴 링크 (DESIGN.md 13장). 애드픽 클라이언트와 변환 규칙은 v1 것을 그대로 쓰고,
 * 캐시만 `v2_affiliate_links` 다.
 */
@Module({
  imports: [AdpickModule, V2CoreModule],
  controllers: [V2RedirectController, V2PhotoCreditsController],
  providers: [
    V2AffiliateLinksRepository,
    V2OutboundLinkService,
    {
      provide: V2_AFFILIATE,
      inject: [CONFIG, V2AffiliateLinksRepository, AdpickService],
      // 같은 메서드(findUsable · upsertMany)를 주므로 v1 서비스가 그대로 돈다.
      useFactory: (config: AppConfig, repo: V2AffiliateLinksRepository, adpick: AdpickService) =>
        new AffiliateService(config, repo as unknown as AffiliateLinksRepository, adpick),
    },
  ],
  exports: [V2OutboundLinkService],
})
export class V2LinksModule {}
