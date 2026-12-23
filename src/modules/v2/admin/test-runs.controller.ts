import { Body, Controller, Post, Req } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiProperty,
} from '@nestjs/swagger';
import { Request } from 'express';

import { adminActorOf } from '../../../common/guards/admin-token.guard';
import { V2CrudRepository } from './crud.repository';
import { V2_ADMIN_PREFIX, V2Admin } from './crud.controller';
import { responseClass, toApi } from './resource';
import { TEST_RUNS, TEST_RUN_COLUMNS } from './resources';
import { MAX_UTTERANCE, V2TestRunsService, parseTestRunBody } from './test-runs.service';

export class V2TestRunBody {
  @ApiProperty({ description: `사용자가 할 말 (최대 ${MAX_UTTERANCE}자). 봇 멘션은 빼고 쓴다`, example: '강릉 바다 보이는 카페 추천해줘' })
  utterance!: string;
  @ApiProperty({
    description: '이어서 할 세션. 비우면 새 세션을 만든다. 같은 세션의 앞 발화가 이전 대화가 된다',
    required: false,
    nullable: true,
    type: Number,
    example: null,
  })
  sessionId?: number | null;
  @ApiProperty({ description: '새 세션 이름 (sessionId 를 비웠을 때만). 비우면 발화', required: false, nullable: true, type: String })
  title?: string | null;
}

const TestRunDto = responseClass('V2TestRunDto', TEST_RUN_COLUMNS);

/**
 * 관리 화면 발화 테스트 — `POST /api/v2/admin/test-runs`.
 * 기록 보기는 같은 경로의 GET (일반 표 컨트롤러).
 */
@Controller(`${V2_ADMIN_PREFIX}/test-runs`)
@V2Admin('v2 관리 · 발화 테스트')
export class V2TestRunsAdminController {
  constructor(
    private readonly service: V2TestRunsService,
    private readonly crud: V2CrudRepository,
  ) {}

  @Post()
  @ApiOperation({
    summary: '발화 테스트',
    description:
      '카카오 사용자가 이 말을 했을 때 **어떻게 분석하고, 어떤 후보를 어떤 점수로 골라, 어떤 카드를 보내는지** ' +
      '를 돌려준다. 카카오 응답과 같은 코드를 탄다.\n\n' +
      '- `parsedQuery`: 분석 결과 (의도·지역·카테고리·태그·시설·날짜·인원·되물을 것)\n' +
      '- `trace.search.ranked`: 후보별 점수 내역 (유사도·태그 점수·인기도·검수 전 감점·거리·확인 안 된 시설). ' +
      '`picked` 가 카드에 나간 곳\n' +
      '- `trace.search.excludedByFacility`: 사용자가 말한 시설이 없어 뺀 곳\n' +
      '- `response`: 카카오 사용자가 받는 응답 JSON 그대로\n\n' +
      '결과는 `v2_test_runs` 에 남고, 카카오 대화·클릭·항공권 검색·사용자 통계에는 남지 않는다. ' +
      'OpenAI 를 부르므로 몇 초 걸리고 요금이 든다.',
  })
  @ApiBody({ type: V2TestRunBody })
  @ApiCreatedResponse({ type: TestRunDto })
  @ApiBadRequestResponse({ description: '본문이 틀렸다' })
  @ApiNotFoundResponse({ description: '없는 세션' })
  async run(@Body() body: unknown, @Req() req: Request) {
    const id = await this.service.run(parseTestRunBody(body), adminActorOf(req));
    return toApi(TEST_RUN_COLUMNS, (await this.crud.get(TEST_RUNS, id))!);
  }
}
