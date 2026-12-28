import { Body, Controller, Inject, Logger, Post, UseGuards } from '@nestjs/common';
import { ApiBody, ApiHeader, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { AppConfig, CONFIG } from '../../config/app.config';
import { SkillTokenGuard } from '../../common/guards/skill-token.guard';
import { MessageOutcome, MessagesRepository } from '../database/repositories/messages.repository';
import { UsersRepository } from '../database/repositories/users.repository';
import { IntentService } from '../intent/intent.service';
import { TRAVEL_HINT, intentFromKeywords } from '../intent/intent.types';
import { findCitiesInText } from '../places/city-table';
import { findCountryInText } from '../places/country-table';
import { PlacesService } from '../places/places.service';
import { Place } from '../places/places.types';
import { SearchService } from '../search/search.service';
import { RouterRequest, SearchKind } from '../search/search.types';
import * as cards from './cards';
import * as t from './templates';
import { cacheKeyOf, needsCursorFallback, offsetOf } from './paging';
import { PendingAskMemory, isAnotherPlaceRequest, looksLikePlaceName } from './pending';
import {
  KakaoSkillPayload,
  blockIdOf,
  botNameOf,
  callbackUrlOf,
  userKeyOf,
  utteranceOf,
} from './dto/skill-payload.dto';
import {
  BUSY_EXAMPLE,
  CALLBACK_ACK_EXAMPLE,
  CARD_RESPONSE_EXAMPLE,
  HELP_RESPONSE_EXAMPLE,
  MORE_REQUEST_EXAMPLE,
  ROUTER_REQUEST_EXAMPLE,
  ROUTER_REQUEST_WITH_CALLBACK_EXAMPLE,
  SEARCH_STARTED_EXAMPLE,
} from './dto/router.example';

/**
 * **유일한 외부 진입점.**
 *
 * 오픈빌더에서 시나리오 블록·엔티티·대표 명령어를 전부 지웠다. 블록이 하나도 없으므로
 * 봇을 멘션한 모든 발화가 폴백으로 떨어지고, 폴백 블록이 이 엔드포인트 하나를 부른다.
 * 호텔·항공권·관광지는 이제 URL 이 아니라 **발화**로 갈린다.
 *
 *   1. 더보기 요청인가 (`clientExtra.cache_key`) → 저장된 행에서 잘라 즉시 반환. AI 0회
 *   2. 여행 신호가 있나 (정규식)            → 없으면 도움말 카드. AI 0회
 *   3. 의도·지역 추출                        → unknown 이면 도움말 / 되묻기
 *   4. 지역 정규화 → place_id
 *   5. 캐시 조회 → 히트면 1페이지, 미스면 선점 후 백그라운드 검색
 *
 * ⚠️ **어떤 예외가 나도 200 + 안내 문구를 돌려준다.** 카카오에 500 을 주면 사용자에게는
 *    원인 불명 오류만 뜨고, 단톡방에서는 그게 봇이 죽은 것처럼 보인다.
 *
 * ⚠️ **늦어도 마찬가지다.** 카카오는 5초를 넘기면 응답을 버리고, 그때 사용자는
 *    말풍선을 아예 못 받는다 — 오류도 도움말도 아닌 **침묵**이다. 그래서 예외만
 *    막아서는 모자라고, `KAKAO_RESPONSE_BUDGET_SECONDS` 안에 못 끝내면 하던 일을
 *    두고 도움말 카드를 먼저 보낸다 ([withinBudget](#)).
 */
/**
 * "예산을 넘겼다" 는 표시. **모듈 스코프여야 한다** — 함수 안에 두면 타입이 그냥
 * `symbol` 이라 응답과 구별되지 않는다.
 */
const LATE = Symbol('late');

@ApiTags('카카오 스킬')
@ApiHeader({
  name: 'X-Skill-Token',
  required: false,
  description:
    'KAKAO_SKILL_TOKEN 을 설정한 경우에만 검증한다. 로컬(.env 비어 있음)에서는 비워두면 된다.',
})
@Controller('api/v1/kakao')
@UseGuards(SkillTokenGuard)
export class RouterController {
  private readonly logger = new Logger(RouterController.name);
  /** "도시 이름만 보내주세요" 라고 해놓고 기다리는 사람들. 발화자별로 5분. */
  private readonly pending = new PendingAskMemory();

  constructor(
    @Inject(CONFIG) private readonly config: AppConfig,
    private readonly intent: IntentService,
    private readonly places: PlacesService,
    private readonly search: SearchService,
    private readonly users: UsersRepository,
    private readonly messages: MessagesRepository,
  ) {}

  @Post('router')
  @ApiOperation({
    summary: '가자고 라우터 (유일한 진입점)',
    description:
      '오픈빌더 **폴백 블록**이 호출한다. 블록이 하나도 없으므로 봇을 멘션한 모든 발화가 ' +
      '여기로 온다.\n\n' +
      '**응답이 한 종류가 아니다.** AI 검색은 7~30초인데 카카오는 5초 안에 응답을 받아야 한다. ' +
      '그래서 저장된 결과가 있을 때만 카드가 바로 나가고, 없으면 검색을 백그라운드로 돌린 뒤 ' +
      '콜백으로 밀어준다.\n\n' +
      '| 상황 | 응답 |\n' +
      '|---|---|\n' +
      '| 저장된 결과 있음 | `listCard` 5건 + 고지 말풍선 + 더보기 버튼 |\n' +
      '| 더보기 (`clientExtra.cache_key`) | 저장된 행에서 잘라 즉시. **AI 호출 0회** |\n' +
      '| 미스 + 콜백 켜짐 | `useCallback` → 잠시 뒤 callbackUrl 로 카드 POST |\n' +
      '| 미스 + 콜백 꺼짐 | "찾고 있어요". 다시 물으면 카드 |\n' +
      '| 다른 사람이 조회 중 | "먼저 찾고 있어요" |\n' +
      '| 여행 무관 / 의도 불명 | "이해하지 못했어요" + 도움말(`guide`) 버튼 |\n\n' +
      '⚠️ **"잘못된 검색입니다" 같은 오류 문구를 쓰지 않는다.** 인사말·잡담까지 오류로 ' +
      '취급하면 단톡방이 딱딱해진다. 탓하지 않고 도움말 버튼으로 다음에 뭘 물을지를 준다.\n\n' +
      '⚠️ **날짜·인원은 검색에 반영되지 않는다.** 캐시를 지역(항공권은 노선·왕복여부)으로만 ' +
      '가르기 때문이다. 대신 카드 아래 말풍선에 반영하지 않았다는 사실을 반드시 적는다.\n\n' +
      '⚠️ **스웨거에서 Execute 하면 대개 "찾고 있어요" 가 나온다.** 실패가 아니라 정상이다 — ' +
      '같은 요청을 한 번 더 보내면 카드가 나온다.',
  })
  @ApiBody({
    description: '오픈빌더 스킬 페이로드',
    examples: {
      호텔: { summary: '기본 (콜백 없음)', value: ROUTER_REQUEST_EXAMPLE },
      콜백: { summary: '콜백 켜진 블록', value: ROUTER_REQUEST_WITH_CALLBACK_EXAMPLE },
      더보기: { summary: '더 보기 버튼 (AI 호출 0회)', value: MORE_REQUEST_EXAMPLE },
    },
  })
  @ApiResponse({
    status: 201,
    description: '상황에 따라 다섯 중 하나',
    content: {
      'application/json': {
        examples: {
          검색중: {
            summary: '미스 + 콜백 꺼짐 — 스웨거에서 보통 이게 나온다',
            value: SEARCH_STARTED_EXAMPLE,
          },
          콜백예약: { summary: '미스 + 콜백 켜짐', value: CALLBACK_ACK_EXAMPLE },
          카드: { summary: '저장된 결과 있음', value: CARD_RESPONSE_EXAMPLE },
          도움말: { summary: '여행 무관 / 의도 불명', value: HELP_RESPONSE_EXAMPLE },
          조회중: { summary: '다른 사람이 먼저 물어봄', value: BUSY_EXAMPLE },
        },
      },
    },
  })
  async route(@Body() payload: KakaoSkillPayload): Promise<t.Json> {
    const request = payload ?? {};
    try {
      return await this.withinBudget(request);
    } catch (err) {
      this.logger.error(
        `router failed utterance=${JSON.stringify(utteranceOf(request))} err=${err}`,
      );
      // 무엇이 터졌든 사용자에게는 "다음에 뭘 물으면 되는지" 를 준다.
      // ⚠️ 여기는 `request()` 가 터졌을 수도 있는 자리라 payload 에서 직접 읽는다.
      return cards.notUnderstoodCard(botNameOf(request));
    }
  }

  // ---------------------------------------------------------------- 내부
  /**
   * **예산 안에 못 끝내면 도움말 카드로 끊는다.**
   *
   * 카카오는 5초를 넘긴 응답을 버린다. 그때 사용자가 받는 것은 오류 메시지가
   * 아니라 **아무것도 아니다** — 단톡방에서는 봇이 질문을 무시한 것처럼 보이고,
   * 그게 "가끔 대답을 안 한다" 의 정체다. 늦은 정답보다 제때 온 도움말이 낫다.
   *
   * ⚠️ **하던 일을 멈추지 않는다.** 백그라운드 검색이 끝나 캐시에 남으면 같은
   *    질문을 다시 했을 때 카드가 바로 나간다. 사용자가 실제로 하는 행동이 그것이다.
   *
   * ⚠️ **여기 걸린다는 건 어딘가 느리다는 뜻이다.** 카드가 나갔다고 해결된 게
   *    아니므로 ERROR 로 남긴다 — 무엇이 예산을 먹었는지는 그 발화의 다른 로그
   *    (`intent (model) … ms=`)에 있다.
   */
  private async withinBudget(payload: KakaoSkillPayload): Promise<t.Json> {
    const budget = this.config.kakaoBudgetMs;
    if (budget <= 0) return this.dispatch(payload);

    let timer: NodeJS.Timeout | undefined;
    const deadline = new Promise<typeof LATE>((resolve) => {
      timer = setTimeout(() => resolve(LATE), budget);
      timer.unref?.();
    });

    const running = this.dispatch(payload);
    // ⚠️ race 가 끝난 뒤에 터지면 받을 사람이 없다. 핸들러 없는 rejection 은
    //    프로세스를 죽이므로 여기서 한 번 더 받아둔다 — 아래 race 가 제때 끝나면
    //    그쪽이 같은 예외를 route() 로 올려보낸다.
    void running.catch(() => undefined);

    try {
      const answer = await Promise.race([running, deadline]);
      if (answer !== LATE) return answer;
    } finally {
      clearTimeout(timer);
    }

    const callbackUrl = callbackUrlOf(payload);
    this.logger.error(
      `예산 ${budget}ms 초과 utterance=${JSON.stringify(utteranceOf(payload))} ` +
        `callback=${callbackUrl ? 'on' : 'off'} — 카카오가 응답을 버리면 말풍선 자체가 안 나간다.`,
    );

    // ⚠️ **콜백이 켜져 있으면 답을 버리지 않는다.** 예전에는 여기서 도움말 카드를
    //    보내고 하던 일을 통째로 버렸는데, 그러면 **제대로 알아들은 질문에도
    //    "어떤 여행을 찾으시나요?" 가 나간다.** 사용자는 자기 문장이 틀린 줄 알고
    //    같은 뜻을 다르게 바꿔 치며 헤맨다 — 테스트에서 반복해서 나온 증상이다.
    //    늦었을 뿐이므로 늦게 보낸다.
    if (callbackUrl) {
      void this.pushWhenReady(running, callbackUrl, botNameOf(payload));
      return t.callbackAck('찾고 있어요. 잠시만요.');
    }

    // 콜백이 꺼져 있으면 밀어줄 길이 없다. 다시 물으면 따뜻해진 캐시가 바로 답한다.
    return cards.slowText(botNameOf(payload));
  }

  /**
   * **예산을 넘겨 끊은 뒤, 늦게 끝난 답을 콜백으로 민다.**
   *
   * ⚠️ **답이 이미 `useCallback` 이면 밀지 않는다.** 그건 검색이 미스라
   *    [SearchService](../search/search.service.ts) 가 백그라운드에서 밀기로
   *    예약했다는 뜻이다. 콜백 URL 은 **1회만 유효해서** 둘이 같이 쏘면 하나는
   *    버려지고, 어느 쪽이 버려질지는 운이다 — 사용자가 카드 대신 "찾고 있어요"
   *    만 받는 경우가 그래서 생긴다.
   *
   * 요청 경로 밖이라 **여기서 던지면 아무도 못 받는다.** 전부 삼킨다.
   */
  private async pushWhenReady(
    running: Promise<t.Json>,
    callbackUrl: string,
    botName: string | null,
  ): Promise<void> {
    const answer = await running.catch((err) => {
      this.logger.error(`late dispatch failed err=${err}`);
      return cards.notUnderstoodCard(botName);
    });
    if (answer?.useCallback) return;
    await this.search.pushCallback(callbackUrl, answer);
  }

  private async dispatch(payload: KakaoSkillPayload): Promise<t.Json> {
    const req = await this.request(payload);

    // 1. 더보기 — AI 를 부르지 않고 저장된 행에서 잘라 보낸다.
    const cacheKey = cacheKeyOf(payload);
    if (cacheKey) return this.search.servePage(cacheKey, offsetOf(payload), req);

    // 1-b. 메시지 버튼 경로. 버튼이 커서를 못 실어서 서버가 기억해둔 걸 쓴다.
    if (needsCursorFallback(payload)) {
      const cursor = this.search.cursorOf(req.userKey);
      if (cursor) return this.search.servePage(cursor.cacheKey, cursor.offset, req);
    }

    // 2. 멘션만 있는 빈 발화 — "@가자고에게 말하기" 버튼이 (프리필 대신) 전송된 경우다.
    //    되묻던 중이었으면 그 흐름을 이어준다. 아니면 사용 가이드를 준다.
    if (!req.utterance) {
      const waitingForCity = this.pending.take(req.userKey);
      if (waitingForCity) {
        this.pending.remember(req.userKey, waitingForCity);
        this.note(req, 'ask_place', waitingForCity.kind);
        return cards.askPlaceNameOnly(waitingForCity.kind, waitingForCity.country, req.botName);
      }
      // 되묻던 것도 없다 — 아직 아무것도 묻지 않았다. 못 알아들은 게 아니므로
      // 무엇을 할 수 있는지(사용 가이드)를 보여준다.
      this.note(req, 'usage_guide');
      return cards.usageGuideCard(req.botName);
    }

    // 2-a. "다른 도시" — 목록에 없는 도시를 가려는 사람의 출구.
    //    카카오에는 입력창을 미리 채우는 버튼이 없으므로, 한 번 되묻고 다음 발화를 받는다.
    //
    //    ⚠️ **도메인 말 없이 "다른 도시" 만 쳐도 받는다.** 나라 되묻기 카드가 「다른 도시를
    //       찾고 있나요?」 라고 묻는데, 그 말 그대로 답하면 아래 2-b 가 "다른 도시" 를
    //       **지명으로 등록해 검색했다.** 되묻던 중이면 그 도메인을 이어받는다.
    if (isAnotherPlaceRequest(req.utterance)) {
      const said = intentFromKeywords(req.utterance);
      const waiting = this.pending.take(req.userKey);
      const kind = said !== 'unknown' ? said : waiting?.kind;
      if (kind) {
        // 어느 나라를 고르다 왔는지 이어받는다 — "베트남 어디로 가세요?" 가
        // "어느 도시 호텔을 찾으세요?" 보다 맥락이 산다.
        const country = waiting?.country ?? null;
        this.pending.remember(req.userKey, { kind, country });
        this.note(req, 'ask_place', kind);
        // ⚠️ **되묻던 중이었으면 짧게 간다**(`again`). 이 사람은 바로 앞 턴에서 예문까지
        //    달린 안내를 봤고, 거기에 "다른 도시" 라고 답한 것이다. 같은 글을 그대로 또
        //    내보내면 자기 말이 안 들린 줄 안다.
        return cards.askPlaceNameOnly(kind, country, req.botName, { again: Boolean(waiting) });
      }
    }

    // 2-b. 되묻기에 대한 대답. **"다낭" 한 마디에는 여행 신호가 없으므로 1차 필터보다 먼저 본다.**
    const waiting = looksLikePlaceName(req.utterance) ? this.pending.take(req.userKey) : null;
    // ⚠️ **알아본 지명만 대답으로 받는다** (strict). 여기는 여행 단어 검사 전이라, 짧은 잡담
    //    (「점심뭐먹지」)도 들어온다. 지명이 아니면 기다림을 되살리고 평소 흐름으로 보낸다 —
    //    거기서 1차 필터가 도움말을 준다.
    const answered = waiting
      ? await this.places.resolve(req.utterance.trim(), null, { strict: true })
      : null;
    if (waiting && !answered) this.pending.remember(req.userKey, waiting);
    if (waiting && answered) {
      const place = answered;
      if (place.kind !== 'country') {
        this.logger.log(`pending answer "${req.utterance}" → ${waiting.kind}/${place.canonicalName}`);
        // 대기 상태를 되살린다. 콜백이 꺼져 있으면 사용자는 같은 말("다낭")을 한 번 더
        // 보내게 되는데, 그때 도움말이 나가면 대화가 끊긴다.
        this.pending.remember(req.userKey, waiting);
        return this.search.serve(
          {
            intent: waiting.kind,
            place: place.canonicalName,
            from: null,
            tripType: 'rt',
            ignored: [],
            placeHint: null,
          },
          place,
          req,
        );
      }
      // 나라를 말했다 — **그 나라의 도시 목록으로 되묻는다.** 「한국 호텔」 을 한 번에
      // 말한 사람과 같은 카드를 받아야 한다(5-b).
      //
      // ⚠️ **예전에는 `askPlaceNameOnly(again)` 으로 갔다.** 그 경로는 country 인자를
      //    버려서, 「한국」 이라고 답한 사람에게 「어느 도시의 호텔을 찾으세요?」 가
      //    **한국을 한 마디도 안 꺼낸 채** 돌아왔다 — 새 정보를 줬는데 못 들은 척하는
      //    꼴이라 사용자는 봇이 기억을 잃은 줄 안다. `again` 은 **같은 안내의 반복**을
      //    막으려던 것이지, 나라를 새로 받은 경우까지 묶으려던 게 아니었다.
      return this.askCity(waiting.kind, place, this.config.flightDefaultOriginName, req);
    }

    // 3. 1차 필터 — 여행과 무관하면 AI 를 아예 부르지 않는다.
    if (!TRAVEL_HINT.test(req.utterance)) {
      // 3-a. **여행 단어는 없는데 지역은 분명하다** (「제주」 「일본」 「서울 갈곳 추천해줘」).
      //      로그에서 가장 흔한 실패였다 — 사람들은 지명 한 마디만 던지는데, 사용
      //      가이드는 「예문을 보고 처음부터 다시 치라」 는 말이라 거기서 대화가 끊겼다.
      //      무엇을 찾는지만 모르므로 그것만 되묻는다.
      //
      // ⚠️ **사전만 본다. 모델을 부르지 않는다.** 이 분기는 여행 신호가 없다고 판정된
      //    자리다. 여기서 모델을 부르면 1차 필터가 막으려던 비용이 그대로 돌아온다.
      //
      // ⚠️ **도시가 둘이면 넘긴다.** 「부산 오사카」 는 항공권 노선일 수 있는데,
      //    어느 쪽을 제목에 넣어도 절반은 틀린다 — 단정하느니 가이드를 준다.
      const cities = findCitiesInText(req.utterance);
      const place = cities.length === 1 ? cities[0].nameKo : findCountryInText(req.utterance)?.nameKo;
      if (place) {
        this.note(req, 'ask_domain');
        return cards.askDomainCard(place, req.botName);
      }
      this.note(req, 'not_understood');
      return cards.notUnderstoodCard(req.botName);
    }

    // 4. 의도 + 지역.
    const parsed = await this.intent.extract(req.utterance);
    if (parsed.intent === 'unknown') {
      this.note(req, 'not_understood');
      return cards.notUnderstoodCard(req.botName);
    }
    // ⚠️ **되물을 때는 반드시 기다리는 상태를 남긴다.** 안 남기면 사용자가 "제주"
    //    한 마디로 답했을 때 받아줄 데가 없고, "제주" 에는 여행 신호가 없어
    //    1차 필터(TRAVEL_HINT)에서 도움말로 떨어진다 — 되묻어 놓고 그 답을 못
    //    알아듣는 꼴이다. "다른 도시" 버튼과 나라 되묻기는 이미 이렇게 한다.
    if (!parsed.place) return this.askPlace(parsed.intent, req);

    // 5. 지역 정규화. 모르는 지명도 등록해서 검색까지는 가본다.
    //    ⚠️ 해석이 지역 정보를 같이 받아왔으면 넘긴다 — 같은 모델에게 같은 지명을
    //       두 번 묻지 않는다. 그 두 번이 직렬이라 5초 예산을 넘겼다.
    const place = await this.places.resolve(parsed.place, parsed.placeHint);
    if (!place) return this.askPlace(parsed.intent, req);

    // 5-b. 나라를 말했으면 검색하지 않고 **그 나라의 도시**로 되묻는다.
    //      나라 단위 검색은 다낭·하노이가 섞인 목록이 되어 아무에게도 쓸모가 없다.
    if (place.kind === 'country') {
      return this.askCity(
        parsed.intent,
        place,
        parsed.from ?? this.config.flightDefaultOriginName,
        req,
      );
    }

    // 6. 캐시 → 응답.
    return this.search.serve(parsed, place, req);
  }

  /**
   * 지역을 되묻는다. **그 사람의 다음 발화를 지명으로 받을 준비까지 한다.**
   *
   * 되묻기와 기억하기가 늘 짝이어야 한다 — 한쪽만 하면 대화가 거기서 끊긴다.
   * 묶어두는 이유가 그것이고, 실제로 이 자리에서 `remember` 가 빠져 있었다.
   */
  private askPlace(kind: SearchKind, req: RouterRequest): t.Json {
    this.pending.remember(req.userKey, { kind, country: null });
    this.note(req, 'ask_place', kind);
    return cards.askPlaceCard(kind, req.botName);
  }

  /**
   * **나라를 말했을 때의 답 하나.** 그 나라의 도시 목록으로 되묻는다.
   *
   * 들어오는 길이 둘이다 — 「한국 호텔」 처럼 한 번에 말한 경우(5-b)와, 지역을
   * 되물어 놓고 그 답으로 나라가 온 경우(2-b). **둘이 같은 카드를 받아야 한다.**
   * 예전에는 뒤쪽만 일반 되묻기로 빠져서, 같은 뜻을 말하고도 도시 목록을 못 봤다.
   *
   * ⚠️ **되묻는 상태를 반드시 남긴다.** 목록에 없는 도시를 가려는 사람이
   *    「다른 도시」 를 누르고 지명 한 마디로 답하는 길이 여기에 달려 있다.
   */
  private async askCity(
    kind: SearchKind,
    country: Place,
    origin: string,
    req: RouterRequest,
  ): Promise<t.Json> {
    const cities = await this.places.citiesOf(country);
    this.pending.remember(req.userKey, { kind, country: country.canonicalName });
    this.note(req, 'ask_city', kind, country.slug);
    return cards.askCityInCountry(kind, country.canonicalName, cities, origin, req.botName);
  }

  /**
   * **검색까지 가지 않은 발화**를 남긴다. 기다리지 않는다.
   *
   * 검색·더보기는 [SearchService](../search/search.service.ts) 가 노출 기록과 짝을
   * 맞춰 직접 남긴다 — 여기서 또 남기면 한 발화가 두 줄이 된다. 그래서 이 함수는
   * `search.serve` / `search.servePage` 로 넘기는 갈래에서는 부르지 않는다.
   *
   * 관리 화면의 "실패한 발화" 가 이 줄들이다. 0002 전에는 아무 흔적도 없었다.
   */
  private note(
    req: RouterRequest,
    outcome: MessageOutcome,
    kind: SearchKind | null = null,
    placeSlug: string | null = null,
  ): void {
    void this.messages
      .log({
        userId: req.userId,
        domain: kind ?? 'none',
        utterance: req.utterance,
        parsedCity: placeSlug,
        outcome,
      })
      .catch((err) => this.logger.warn(`message log failed outcome=${outcome} err=${err}`));
  }

  /** 요청 한 건의 맥락. 사용자 등록까지가 여기 책임이고, 메시지 로그는 검색 쪽이 남긴다. */
  private async request(payload: KakaoSkillPayload): Promise<RouterRequest> {
    const userKey = userKeyOf(payload);
    const user = await this.users.getOrCreate(userKey);
    return {
      utterance: utteranceOf(payload),
      userKey,
      userId: (user?.id as string) ?? null,
      callbackUrl: callbackUrlOf(payload),
      blockId: blockIdOf(payload),
      started: Date.now(),
      botName: botNameOf(payload),
    };
  }
}
