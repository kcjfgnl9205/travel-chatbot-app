import { Inject, Injectable, Logger } from '@nestjs/common';

import { AppConfig, CONFIG } from '../../../config/app.config';
import { fetchWithTimeout } from '../../../common/fetch';
import { UsersRepository } from '../../database/repositories/users.repository';
import { KakaoSkillPayload, botNameOf, userKeyOf, utteranceOf } from '../../kakao/dto/skill-payload.dto';
import * as t from '../../kakao/templates';
import { ChatTurn } from '../ai/query.types';
import { V2ChatRepository } from '../db/chat.repository';
import { V2OutboundLinkService } from '../links/outbound-link.service';
import { seoulToday } from '../recommend/dates';
import { V2MetaService } from '../recommend/meta.service';
import { V2AnswerService } from './answer.service';
import * as cards from './cards';

/** 분석기에 넘기는 이전 대화 수 (7장 "최근 대화 조회"). */
export const HISTORY_SIZE = 6;

/**
 * v2 대화 한 턴 (DESIGN.md 2장 처리 흐름).
 *
 *   사용자 → 대화 저장 → 질의 분석 → 의도별 처리 → 봇 메시지 저장 → 링크 발급 → 카드
 *
 * 예외를 올리지 않는다 — 무엇이 터져도 안내 문구를 돌려준다. 카카오에 500 을 주면
 * 사용자는 원인 모를 오류만 본다.
 */
@Injectable()
export class V2ChatService {
  private readonly logger = new Logger(V2ChatService.name);

  constructor(
    @Inject(CONFIG) private readonly config: AppConfig,
    private readonly users: UsersRepository,
    private readonly chat: V2ChatRepository,
    private readonly meta: V2MetaService,
    private readonly answers: V2AnswerService,
    private readonly links: V2OutboundLinkService,
  ) {}

  async handle(payload: KakaoSkillPayload, now = new Date()): Promise<t.Json> {
    const botName = botNameOf(payload);
    try {
      return await this.turn(payload, botName, now);
    } catch (err) {
      this.logger.error(`v2 turn failed utterance=${JSON.stringify(utteranceOf(payload))} err=${(err as Error)?.stack ?? err}`);
      return cards.errorText(botName);
    }
  }

  private async turn(payload: KakaoSkillPayload, botName: string | null, now: Date): Promise<t.Json> {
    const utterance = utteranceOf(payload);
    if (!utterance) return cards.helpText(botName);

    const user = await this.users.getOrCreate(userKeyOf(payload));
    const userId = user?.id ?? null;
    const sessionId =
      (await this.chat.activeSession(userId, this.config.v2SessionIdleMinutes)) ??
      (await this.chat.createSession(userId));

    const [history, meta] = await Promise.all([this.chat.recent(sessionId, HISTORY_SIZE), this.meta.get()]);
    const recentPlaces = await this.answers.recentPlacesOf(history);
    const today = seoulToday(now);

    const { parsed } = await this.answers.analyze({
      utterance,
      today,
      history: history.map((m): ChatTurn => ({ role: m.role, content: m.content })),
      recentPlaces,
      meta,
    });

    await this.chat.addMessage({
      sessionId,
      role: 'USER',
      content: utterance,
      rewrittenQuery: parsed?.rewrittenQuery ?? null,
      parsedQuery: parsed,
    });
    // 통계용이다. 실패해도 답은 나간다.
    if (userId) {
      await this.chat
        .touchUser(userId)
        .catch((err) => this.logger.warn(`v2 touch user failed user=${userId} err=${err}`));
    }

    const reply = await this.answers.reply(parsed, { meta, today, now, userId, utterance, botName, record: true });

    const messageId = await this.chat.addMessage({
      sessionId,
      role: 'ASSISTANT',
      content: reply.text,
      placeIds: reply.placeIds ?? null,
    });
    const issued = reply.links?.length ? await this.links.issue(reply.links, { userId, messageId }) : [];
    this.logger.log(
      `v2 turn session=${sessionId} intent=${parsed?.intent ?? 'FAILED'} stage=${reply.trace.stage} ` +
        `places=${reply.placeIds?.length ?? 0} links=${issued.length}`,
    );
    return reply.render(issued);
  }

  /** 예산을 넘겨 늦게 끝난 답을 콜백으로 보낸다. 콜백 주소는 한 번만 쓸 수 있다. */
  async pushCallback(callbackUrl: string, body: t.Json): Promise<void> {
    try {
      await fetchWithTimeout(
        callbackUrl,
        { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) },
        this.config.kakaoCallbackTimeoutMs,
        async (res) => {
          if (!res.ok) {
            const detail = (await res.text().catch(() => '')).slice(0, 200);
            this.logger.warn(`v2 kakao callback rejected status=${res.status} body=${detail}`);
          }
        },
      );
    } catch (err) {
      this.logger.warn(`v2 kakao callback failed err=${err}`);
    }
  }
}
