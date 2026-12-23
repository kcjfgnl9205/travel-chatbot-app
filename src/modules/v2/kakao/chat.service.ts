import { Inject, Injectable, Logger } from '@nestjs/common';

import { AppConfig, CONFIG } from '../../../config/app.config';
import { fetchWithTimeout } from '../../../common/fetch';
import { UsersRepository } from '../../database/repositories/users.repository';
import { KakaoSkillPayload, botNameOf, userKeyOf, utteranceOf } from '../../kakao/dto/skill-payload.dto';
import * as t from '../../kakao/templates';
import { ChatTurn, ParsedQuery, RecentPlace } from '../ai/query.types';
import { AnalyzeFailedError, V2QueryAnalyzerService } from '../ai/query-analyzer.service';
import { V2ChatRepository } from '../db/chat.repository';
import { V2PlacesRepository } from '../db/places.repository';
import { IssuedLink, V2OutboundLinkService } from '../links/outbound-link.service';
import { seoulToday } from '../recommend/dates';
import { V2FlightService } from '../recommend/flight.service';
import { LinkSpec } from '../recommend/link-spec';
import { Meta, V2MetaService } from '../recommend/meta.service';
import { V2PlaceSearchService } from '../recommend/place-search.service';
import * as cards from './cards';

/** 분석기에 넘기는 이전 대화 수 (7장 "최근 대화 조회"). */
export const HISTORY_SIZE = 6;

/**
 * 답 하나. 링크는 봇 메시지를 저장한 **뒤에** 발급해야 해서(메시지 id 를 가리킨다)
 * 카드를 바로 만들지 않고 `render` 로 미룬다.
 */
interface Reply {
  /** 대화 기록에 남길 봇의 말. 다음 질문의 "이전 대화" 가 된다. */
  text: string;
  placeIds?: number[];
  links?: LinkSpec[];
  render: (links: IssuedLink[]) => t.Json;
}

/** 링크 없는 답. 기록에는 사용자가 본 글을 그대로 남긴다 — 다음 분석의 "이전 대화" 가 된다. */
const plain = (json: t.Json): Reply => ({ text: textOf(json), render: () => json });

/** 응답 JSON 의 첫 말풍선 글. */
export function textOf(json: t.Json): string {
  const outputs = ((json.template as t.Json | undefined)?.outputs ?? []) as t.Json[];
  for (const o of outputs) {
    const simple = (o.simpleText as { text?: string } | undefined)?.text;
    if (simple) return simple;
    const card = o.textCard as { title?: string; description?: string } | undefined;
    if (card?.description) return [card.title, card.description].filter(Boolean).join('\n');
  }
  return '';
}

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
    private readonly places: V2PlacesRepository,
    private readonly meta: V2MetaService,
    private readonly analyzer: V2QueryAnalyzerService,
    private readonly placeSearch: V2PlaceSearchService,
    private readonly flights: V2FlightService,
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
    const recentPlaces = await this.recentPlacesOf(history);
    const today = seoulToday(now);

    let parsed: ParsedQuery | null = null;
    try {
      parsed = await this.analyzer.analyze({
        utterance,
        today,
        history: history.map((m): ChatTurn => ({ role: m.role, content: m.content })),
        recentPlaces,
        meta,
      });
    } catch (err) {
      if (!(err instanceof AnalyzeFailedError)) throw err;
      this.logger.warn(`v2 analyze failed utterance=${JSON.stringify(utterance)} err=${err.message}`);
    }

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

    const reply = parsed
      ? await this.reply(parsed, { meta, today, now, userId, utterance, botName })
      : plain(cards.notUnderstoodText(botName));

    const messageId = await this.chat.addMessage({
      sessionId,
      role: 'ASSISTANT',
      content: reply.text,
      placeIds: reply.placeIds ?? null,
    });
    const issued = reply.links?.length ? await this.links.issue(reply.links, { userId, messageId }) : [];
    this.logger.log(
      `v2 turn session=${sessionId} intent=${parsed?.intent ?? 'FAILED'} places=${reply.placeIds?.length ?? 0} links=${issued.length}`,
    );
    return reply.render(issued);
  }

  private async reply(
    parsed: ParsedQuery,
    ctx: { meta: Meta; today: string; now: Date; userId: string | null; utterance: string; botName: string | null },
  ): Promise<Reply> {
    const { botName, meta } = ctx;
    if (parsed.missing.length) {
      return plain(cards.askMissingText(parsed.missing, botName));
    }

    switch (parsed.intent) {
      case 'PLACE_RECOMMEND': {
        const search = await this.placeSearch.search(parsed, ctx);
        if (search.kind === 'unknown-region') {
          return plain(cards.unknownRegionText(search.name, botName));
        }
        if (!search.places.length) {
          return plain(cards.noPlacesText(search, meta, botName));
        }
        return {
          // 다음 질문의 "거기" 를 풀 수 있게 이름을 남긴다.
          text: `추천: ${search.places.map((p) => p.name).join(', ')}`,
          placeIds: search.places.map((p) => p.id),
          links: search.places.map((p) => p.link),
          render: (issued) => cards.placesCard(search, issued, meta, botName),
        };
      }
      case 'FLIGHT_SEARCH': {
        const plan = await this.flights.plan(parsed, ctx);
        if (plan.kind !== 'ok') {
          return plain(cards.flightProblemText(plan, botName));
        }
        return {
          text: `항공권: ${plan.origin.label} → ${plan.dest.label} ${plan.departDate}${plan.returnDate ? ` ~ ${plan.returnDate}` : ' 편도'}`,
          links: plan.links,
          render: (issued) => cards.flightCard(plan, issued, botName),
        };
      }
      case 'COURSE_RECOMMEND':
        return plain(cards.comingSoonText('COURSE', botName));
      case 'DESTINATION_RECOMMEND':
        return plain(cards.comingSoonText('DESTINATION', botName));
      default:
        return plain(cards.helpText(botName));
    }
  }

  /** 마지막으로 추천한 장소들. "거기 근처" 의 후보다. */
  private async recentPlacesOf(history: { role: string; place_ids: number[] | null }[]): Promise<RecentPlace[]> {
    const last = [...history].reverse().find((m) => m.role === 'ASSISTANT' && Array.isArray(m.place_ids) && m.place_ids.length);
    if (!last?.place_ids) return [];
    const rows = await this.places.basics(last.place_ids.map(Number));
    const byId = new Map(rows.map((r) => [Number(r.id), r.name]));
    return last.place_ids.map(Number).filter((id) => byId.has(id)).map((id) => ({ id, name: byId.get(id)! }));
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
