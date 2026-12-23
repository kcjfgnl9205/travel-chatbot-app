import { Body, Controller, Inject, Logger, Post, UseGuards } from '@nestjs/common';
import { ApiBody, ApiHeader, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { AppConfig, CONFIG } from '../../../config/app.config';
import { SkillTokenGuard } from '../../../common/guards/skill-token.guard';
import { KakaoSkillPayload, botNameOf, callbackUrlOf, utteranceOf } from '../../kakao/dto/skill-payload.dto';
import { ROUTER_REQUEST_EXAMPLE, ROUTER_REQUEST_WITH_CALLBACK_EXAMPLE } from '../../kakao/dto/router.example';
import * as t from '../../kakao/templates';
import * as cards from './cards';
import { V2ChatService } from './chat.service';

const LATE = Symbol('late');

/**
 * v2 카카오 진입점 (`POST /api/v2/kakao/router`). v1(`/api/v1/kakao/router`)과 따로 돈다 —
 * 오픈빌더에서 어느 블록이 어느 쪽을 부를지 고른다.
 *
 * 카카오는 5초 안에 답을 받아야 한다. `KAKAO_RESPONSE_BUDGET_SECONDS` 안에 못 끝내면
 * 콜백이 켜진 블록은 `useCallback` 으로 받아두고 끝난 답을 밀어주고, 꺼진 블록은
 * "다시 보내 달라" 를 돌려준다. 하던 일은 멈추지 않는다.
 */
@ApiTags('v2 카카오 스킬')
@ApiHeader({ name: 'X-Skill-Token', required: false, description: 'KAKAO_SKILL_TOKEN 을 설정한 경우에만 검증한다.' })
@Controller('api/v2/kakao')
@UseGuards(SkillTokenGuard)
export class V2KakaoController {
  private readonly logger = new Logger(V2KakaoController.name);

  constructor(
    @Inject(CONFIG) private readonly config: AppConfig,
    private readonly chat: V2ChatService,
  ) {}

  @Post('router')
  @ApiOperation({
    summary: 'v2 추천 (질의 분석 → DB 검색 → 점수 정렬 → 카드)',
    description:
      '오픈빌더 스킬이 부른다. 발화를 LLM 으로 분석하고(`v2_query`), v2 테이블에서 장소를 골라 ' +
      'listCard 로 답하거나 항공권 검색 링크를 준다. 대화는 `v2_chat_sessions`·`v2_chat_messages` 에 ' +
      '남고, 카드의 링크는 `/v2/r/{clickId}` 를 거친다.\n\n' +
      '| 상황 | 응답 |\n|---|---|\n' +
      '| 장소 추천 | `listCard` 최대 5곳 + 안내 + 멘션 버튼 |\n' +
      '| 항공권 | `textCard` + 판매처 버튼 3개 |\n' +
      '| 지역·날짜가 빠짐 | 되묻는 글 |\n' +
      '| 코스·여행지 추천 | 준비 중 안내 |\n' +
      '| 예산 초과 + 콜백 켜짐 | `useCallback` → 끝나면 callbackUrl 로 POST |',
  })
  @ApiBody({
    description: '오픈빌더 스킬 페이로드',
    examples: {
      기본: { summary: '콜백 없음', value: ROUTER_REQUEST_EXAMPLE },
      콜백: { summary: '콜백 켜진 블록', value: ROUTER_REQUEST_WITH_CALLBACK_EXAMPLE },
    },
  })
  @ApiResponse({ status: 201, description: '카카오 SkillResponse' })
  async route(@Body() payload: KakaoSkillPayload): Promise<t.Json> {
    const request = payload ?? {};
    const botName = botNameOf(request);
    const budget = this.config.kakaoBudgetMs;
    const running = this.chat.handle(request);
    if (budget <= 0) return running;

    let timer: NodeJS.Timeout | undefined;
    const deadline = new Promise<typeof LATE>((resolve) => {
      timer = setTimeout(() => resolve(LATE), budget);
      timer.unref?.();
    });
    try {
      const answer = await Promise.race([running, deadline]);
      if (answer !== LATE) return answer;
    } finally {
      clearTimeout(timer);
    }

    const callbackUrl = callbackUrlOf(request);
    this.logger.warn(
      `v2 예산 ${budget}ms 초과 utterance=${JSON.stringify(utteranceOf(request))} callback=${callbackUrl ? 'on' : 'off'}`,
    );
    if (callbackUrl) {
      // handle() 은 예외를 올리지 않는다.
      void running.then((answer) => this.chat.pushCallback(callbackUrl, answer));
      return t.callbackAck('찾고 있어요. 잠시만요.');
    }
    return cards.slowText(botName);
  }
}
