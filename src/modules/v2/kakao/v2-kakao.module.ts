import { Module } from '@nestjs/common';

import { SkillTokenGuard } from '../../../common/guards/skill-token.guard';
import { V2LinksModule } from '../links/v2-links.module';
import { V2CoreModule } from '../v2-core.module';
import { V2ChatService } from './chat.service';
import { V2KakaoController } from './kakao.controller';

@Module({
  imports: [V2CoreModule, V2LinksModule],
  controllers: [V2KakaoController],
  providers: [V2ChatService, SkillTokenGuard],
})
export class V2KakaoModule {}
