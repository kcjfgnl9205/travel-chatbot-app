import { Module } from '@nestjs/common';

import { BotMessagesAdminController } from './bot-messages-admin.controller';
import { BotMessagesService } from './bot-messages.service';

/**
 * 봇 문구 — 관리 화면에서 고친 문구를 읽어 카드 함수에 끼우고, 고치는 API 를 연다.
 * `BotMessagesRepository` 는 DatabaseModule 이 @Global 로 내보낸다.
 */
@Module({ providers: [BotMessagesService], controllers: [BotMessagesAdminController] })
export class BotMessagesModule {}
