import { Inject, Injectable, Logger } from '@nestjs/common';

import { AppConfig, CONFIG } from '../../../config/app.config';
import * as t from '../../kakao/templates';
import { ChatTurn, ParsedQuery, RecentPlace } from '../ai/query.types';
import { V2PlaceFillService } from '../ai/place-fill.service';
import { AnalyzeFailedError, V2QueryAnalyzerService } from '../ai/query-analyzer.service';
import { V2PlacesRepository } from '../db/places.repository';
import { IssuedLink } from '../links/outbound-link.service';
import { FlightPlan, ShownPrice, V2FlightService } from '../recommend/flight.service';
import { LinkSpec } from '../recommend/link-spec';
import { Meta } from '../recommend/meta.service';
import { PlaceSearchTrace, V2PlaceSearchService } from '../recommend/place-search.service';
import * as cards from './cards';

/** 어디서 끝났나. 관리 화면 발화 테스트가 보여준다. */
export type AnswerStage =
  | 'analyze-failed'
  | 'ask'
  | 'unknown-region'
  | 'no-places'
  | 'places'
  | 'flight-problem'
  | 'flight-browse'
  | 'flight-cheapest'
  | 'flight'
  | 'coming-soon'
  | 'help';

/** 검색 과정. 카카오 응답에는 쓰지 않고, 관리 화면 발화 테스트가 저장·표시한다. */
export interface AnswerTrace {
  stage: AnswerStage;
  /** 장소 추천일 때 찾은 지역 (근처 검색이면 기준 장소의 지역). */
  region: { id: number; name: string; level: string } | null;
  /** "거기 근처" 의 기준 장소. */
  center: { id: number; name: string } | null;
  radiusM: number | null;
  search: PlaceSearchTrace | null;
  /** 결과가 모자라 백그라운드로 채우기 시작했나 (11장). 카드의 "더 찾아볼게요" 와 같은 값이다. */
  filling: boolean;
  flight: {
    origin: string;
    originAirport: string | null;
    destination: string;
    destinationAirport: string | null;
    departDate: string | null;
    returnDate: string | null;
    price: ShownPrice | null;
    priceHidden: string[];
  } | null;
}

/**
 * 답 하나. 링크는 카카오에서는 봇 메시지를 저장한 **뒤에** 발급해야 해서(메시지 id 를
 * 가리킨다) 카드를 바로 만들지 않고 `render` 로 미룬다.
 */
export interface Reply {
  /** 대화 기록에 남길 봇의 말. 다음 질문의 "이전 대화" 가 된다. */
  text: string;
  placeIds?: number[];
  links?: LinkSpec[];
  render: (links: IssuedLink[]) => t.Json;
  trace: AnswerTrace;
}

/** 대화 기록에 남길 일정 한 토막. 카드가 아니라 다음 턴이 읽는 글이다. */
function flightWhen(plan: Extract<FlightPlan, { kind: 'ok' }>): string {
  const when = plan.departDate
    ? `${plan.departDate}${plan.returnDate ? ` ~ ${plan.returnDate}` : ''}`
    : plan.departMonth
      ? `${plan.departMonth} 중`
      : '날짜 미정';
  return `${when} ${plan.oneWay ? '편도' : '왕복'}`;
}

const emptyTrace = (stage: AnswerStage): AnswerTrace => ({
  stage,
  region: null,
  center: null,
  radiusM: null,
  search: null,
  filling: false,
  flight: null,
});

/** 링크 없는 답. 기록에는 사용자가 본 글을 그대로 남긴다 — 다음 분석의 "이전 대화" 가 된다. */
const plain = (json: t.Json, trace: AnswerTrace): Reply => ({ text: textOf(json), render: () => json, trace });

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

export interface AnswerContext {
  meta: Meta;
  today: string;
  now: Date;
  userId: string | null;
  utterance: string;
  botName: string | null;
  /** false 면 항공권 검색 기록(`v2_flight_searches`)을 남기지 않는다. 관리 화면 발화 테스트. */
  record: boolean;
}

/**
 * 발화 → 분석 → 답. **카카오 입구와 관리 화면 발화 테스트가 같은 코드를 탄다** —
 * 테스트용 길을 따로 만들면 그건 실제 응답을 검증하는 게 아니라 비슷한 걸 하나 더 만드는 것이다.
 *
 * 저장(대화·링크·사용자 활동)은 부르는 쪽이 한다.
 */
@Injectable()
export class V2AnswerService {
  private readonly logger = new Logger(V2AnswerService.name);

  constructor(
    @Inject(CONFIG) private readonly config: AppConfig,
    private readonly places: V2PlacesRepository,
    private readonly analyzer: V2QueryAnalyzerService,
    private readonly placeSearch: V2PlaceSearchService,
    private readonly flights: V2FlightService,
    private readonly fills: V2PlaceFillService,
  ) {}

  /** 분석. 실패하면 parsed 가 null 이고 error 에 이유가 있다 (카카오에는 "이해하지 못했어요"). */
  async analyze(input: {
    utterance: string;
    today: string;
    history: ChatTurn[];
    recentPlaces: RecentPlace[];
    meta: Meta;
  }): Promise<{ parsed: ParsedQuery | null; error: string | null; ms: number }> {
    const started = Date.now();
    try {
      const parsed = await this.analyzer.analyze(input);
      return { parsed, error: null, ms: Date.now() - started };
    } catch (err) {
      if (!(err instanceof AnalyzeFailedError)) throw err;
      this.logger.warn(`v2 analyze failed utterance=${JSON.stringify(input.utterance)} err=${err.message}`);
      return { parsed: null, error: err.message, ms: Date.now() - started };
    }
  }

  async reply(parsed: ParsedQuery | null, ctx: AnswerContext): Promise<Reply> {
    const { botName, meta } = ctx;
    if (!parsed) return plain(cards.notUnderstoodText(botName), emptyTrace('analyze-failed'));
    if (parsed.missing.length) return plain(cards.askMissingText(parsed.missing, botName), emptyTrace('ask'));

    switch (parsed.intent) {
      case 'PLACE_RECOMMEND': {
        const search = await this.placeSearch.search(parsed, ctx);
        if (search.kind === 'unknown-region') {
          return plain(cards.unknownRegionText(search.name, botName), emptyTrace('unknown-region'));
        }
        // 모자라면 뒤에서 채운다 (11장). 카카오 콜백은 한 번뿐이라 **이번 답에는 못 넣는다** —
        // 그래서 "잠시 뒤 다시 물어보세요" 라고 적고, 다음 질문부터 결과에 들어간다.
        const filling =
          ctx.record &&
          search.places.length < this.config.v2FillMinResults &&
          search.region !== null &&
          this.fills.startInBackground(search.region, search.categories);
        const trace: AnswerTrace = {
          ...emptyTrace(search.places.length ? 'places' : 'no-places'),
          region: search.region ? { id: search.region.id, name: search.region.name, level: search.region.level } : null,
          center: search.center,
          radiusM: search.radiusM,
          search: search.trace,
          filling,
        };
        if (!search.places.length) return plain(cards.noPlacesText(search, meta, botName, filling), trace);
        return {
          // 다음 질문의 "거기" 를 풀 수 있게 이름을 남긴다.
          text: `추천: ${search.places.map((p) => p.name).join(', ')}`,
          placeIds: search.places.map((p) => p.id),
          links: search.places.map((p) => p.link),
          render: (issued) => cards.placesCard(search, issued, meta, botName, filling),
          trace,
        };
      }
      case 'FLIGHT_SEARCH': {
        const plan = await this.flights.plan(parsed, ctx);
        // 도착지를 안 말한 것은 문제가 아니다. 갈 수 있는 곳을 보여주고 고르게 한다.
        // 링크를 걸지 않으므로(줄을 누르면 발화로 돌아온다) 추적할 것도 없다.
        if (plan.kind === 'browse') {
          // ⚠️ **`plain()` 을 쓰면 안 된다.** 목록은 listCard 라 `textOf` 가 읽지 못하고,
          //    멘션 카드의 "…에게 이어서 말하기" 가 봇의 답으로 기록된다. 그러면 다음 턴의
          //    "이전 대화" 가 엉뚱해지고, 못 찾은 발화 집계(12장)도 이 턴을 실패로 센다.
          //    보여준 도시를 적어 두면 다음 턴의 "두 번째 거" 도 풀 수 있다.
          const listed = plan.dests.map((d) => d.label).join(', ');
          return {
            text: listed
              ? `항공권: ${plan.origin.label}에서 ${plan.suggested ? '권하는' : '갈 수 있는'} 곳 — ${listed}`
              : textOf(cards.flightBrowseCard(plan, botName)),
            links: [],
            render: () => cards.flightBrowseCard(plan, botName),
            trace: {
              ...emptyTrace('flight-browse'),
              flight: {
                origin: plan.origin.city.code,
                originAirport: plan.origin.searchAirport,
                destination: plan.dests.map((d) => d.city.code).join(','),
                destinationAirport: null,
                departDate: null,
                returnDate: null,
                price: null,
                priceHidden: [],
              },
            },
          };
        }
        if (plan.kind === 'cheapest') {
          // 목록과 같은 이유로 `plain()` 을 쓰지 않는다 — 고른 노선과 값을 기록에 남긴다.
          // `항공권: ` 으로 시작해야 못 찾은 발화 집계(12장)가 성공으로 센다.
          const listed = plan.picks
            .map((p) => (p.price ? `${p.label} ${p.price.month} ${Math.round(p.price.perAdult)}원` : p.label))
            .join(', ');
          return {
            text: listed
              ? `항공권: ${plan.origin.label} 출발${cards.cheapestScope(plan) ? ` ${cards.cheapestScope(plan)}` : ''}${plan.month ? ` ${plan.month}` : ''} 최저가 — ${listed}`
              : textOf(cards.flightCheapestCard(plan, botName)),
            links: [],
            render: () => cards.flightCheapestCard(plan, botName),
            trace: {
              ...emptyTrace('flight-cheapest'),
              flight: {
                origin: plan.origin.city.code,
                originAirport: plan.origin.searchAirport,
                destination: plan.picks.map((p) => p.city.code).join(','),
                destinationAirport: null,
                departDate: null,
                returnDate: null,
                price: null,
                priceHidden: [],
              },
            },
          };
        }
        if (plan.kind !== 'ok') return plain(cards.flightProblemText(plan, botName), emptyTrace('flight-problem'));
        return {
          // ⚠️ 날짜를 말하지 않으면 `departDate` 가 null 이다. 그대로 끼우면 다음 턴의
          //    "이전 대화" 에 `오사카 null 편도` 가 남는다. 편도 판정도 `returnDate` 가
          //    아니라 `oneWay` 로 한다 — 날짜를 안 말한 왕복도 `returnDate` 는 null 이다.
          text: `항공권: ${plan.origin.label} → ${plan.dest.label} ${flightWhen(plan)}`,
          links: plan.links,
          render: (issued) => cards.flightCard(plan, issued, botName),
          trace: {
            ...emptyTrace('flight'),
            flight: {
              origin: plan.origin.city.code,
              originAirport: plan.origin.searchAirport,
              destination: plan.dest.city.code,
              destinationAirport: plan.dest.searchAirport,
              departDate: plan.departDate,
              returnDate: plan.returnDate,
              price: plan.price,
              priceHidden: plan.priceHidden,
            },
          },
        };
      }
      case 'COURSE_RECOMMEND':
        return plain(cards.comingSoonText('COURSE', botName), emptyTrace('coming-soon'));
      case 'DESTINATION_RECOMMEND':
        return plain(cards.comingSoonText('DESTINATION', botName), emptyTrace('coming-soon'));
      default:
        return plain(cards.helpText(botName), emptyTrace('help'));
    }
  }

  /** 마지막으로 추천한 장소들. "거기 근처" 의 후보다. */
  async recentPlacesOf(history: { role: string; place_ids: number[] | null }[]): Promise<RecentPlace[]> {
    const last = [...history]
      .reverse()
      .find((m) => m.role === 'ASSISTANT' && Array.isArray(m.place_ids) && m.place_ids.length);
    if (!last?.place_ids) return [];
    const rows = await this.places.basics(last.place_ids.map(Number));
    const byId = new Map(rows.map((r) => [Number(r.id), r.name]));
    return last.place_ids
      .map(Number)
      .filter((id) => byId.has(id))
      .map((id) => ({ id, name: byId.get(id)! }));
  }
}
