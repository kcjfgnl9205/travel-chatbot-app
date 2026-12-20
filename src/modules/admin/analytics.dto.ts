import { ApiProperty } from '@nestjs/swagger';

import { PaginationDto } from '../../common/pagination';
import { MESSAGE_OUTCOMES } from '../database/repositories/messages.repository';

/**
 * 관리 화면 통계의 **응답 모양**. 명세(Swagger)로 나가서 관리 화면이 타입을 만든다.
 *
 * ⚠️ **컨트롤러가 이 클래스를 반환 타입으로 쓴다.** 그래서 컨트롤러가 칸을 빼먹거나
 *    이름을 틀리면 컴파일이 깨진다 — 명세와 실제 응답이 조용히 갈라지지 않는다.
 *    (칸을 **더** 내보내는 것은 못 잡는다. 칸을 늘릴 때는 여기도 같이 늘린다.)
 *
 * 시각은 전부 ISO-8601 UTC 문자열(`...Z`), 비율(ctr·…Rate)은 퍼센트 소수 첫째 자리다.
 */

const COUNTS = {
  type: 'object',
  additionalProperties: { type: 'integer' },
} as const;

export class PeriodDto {
  @ApiProperty({ description: '서울 날짜 (포함)', example: '2026-12-13' })
  from!: string;

  @ApiProperty({ description: '서울 날짜 (포함)', example: '2026-12-19' })
  to!: string;
}

// ------------------------------------------------------------ overview
export class OverviewMessagesDto {
  @ApiProperty({ description: '발화 수' })
  total!: number;

  @ApiProperty({ description: '발화한 사람 수 (중복 제거)' })
  users!: number;

  @ApiProperty({ description: '기간 안에 처음 본 사람 수' })
  newUsers!: number;

  @ApiProperty({
    ...COUNTS,
    description: `응답 종류별 발화 수. 키: ${MESSAGE_OUTCOMES.join(' · ')} (0 인 키는 빠진다)`,
    example: { search: 120, not_understood: 14, ask_place: 9 },
  })
  outcomes!: Record<string, number>;

  @ApiProperty({
    ...COUNTS,
    description: '도메인별 발화 수. 키: hotel · flight · attraction · none(검색까지 안 간 발화)',
    example: { hotel: 80, flight: 30, attraction: 10, none: 23 },
  })
  domains!: Record<string, number>;
}

export class OverviewResultsDto {
  @ApiProperty({ description: '나간 추천 카드 수' })
  recommendations!: number;

  @ApiProperty({ description: '줄이 1개 이상인 카드 수' })
  withItems!: number;

  @ApiProperty({ description: '줄이 0개였던 카드 비율 (%)', example: 3.2 })
  emptyRate!: number;

  @ApiProperty({ description: '저장된 결과로 바로 나간 비율 (%)', example: 71.5 })
  cacheHitRate!: number;

  @ApiProperty({ description: '평균 응답 시간 (ms). 카드가 없으면 null', nullable: true, type: Number })
  avgLatencyMs!: number | null;
}

export class OverviewClicksDto {
  @ApiProperty({ description: '노출된 줄 수 (호텔·항공권)' })
  impressions!: number;

  @ApiProperty({ description: '클릭 수 (같은 줄을 여러 번 누르면 여러 번)' })
  clicks!: number;

  @ApiProperty({ description: '한 번 이상 눌린 줄 수' })
  clickedItems!: number;

  @ApiProperty({ description: 'clicks / impressions (%)', example: 4.8 })
  ctr!: number;
}

export class OverviewDto {
  @ApiProperty({ type: PeriodDto })
  period!: PeriodDto;

  @ApiProperty({ type: OverviewMessagesDto })
  messages!: OverviewMessagesDto;

  @ApiProperty({ type: OverviewResultsDto })
  results!: OverviewResultsDto;

  @ApiProperty({ type: OverviewClicksDto })
  clicks!: OverviewClicksDto;
}

// ------------------------------------------------------------ daily
export class DailyRowDto {
  @ApiProperty({ description: '서울 날짜', example: '2026-12-19' })
  day!: string;

  @ApiProperty() messages!: number;
  @ApiProperty({ description: '발화한 사람 수' }) users!: number;
  @ApiProperty({ description: '그날 처음 본 사람 수' }) newUsers!: number;
  @ApiProperty({ description: '못 알아들은 발화 수' }) notUnderstood!: number;
  @ApiProperty({ description: '나간 추천 카드 수 (관광지 포함)' }) recommendations!: number;
  @ApiProperty({ description: '노출된 줄 수 (호텔·항공권)' }) impressions!: number;
  @ApiProperty({ description: '그날 노출된 줄에서 나온 클릭 수' }) clicks!: number;
  @ApiProperty({ description: '%' }) ctr!: number;
}

export class DailyDto {
  @ApiProperty({ type: PeriodDto })
  period!: PeriodDto;

  @ApiProperty({ type: [DailyRowDto], description: '기간의 모든 날. 빈 날도 0 으로 들어 있다' })
  days!: DailyRowDto[];
}

// ------------------------------------------------------------ messages
export class MessageResultDto {
  @ApiProperty() recommendationId!: string;

  @ApiProperty({ description: '결과를 만든 쪽 (openai · link · db …)', nullable: true, type: String })
  provider!: string | null;

  @ApiProperty({ description: '카드의 줄 수' }) itemCount!: number;
  @ApiProperty({ description: '저장된 결과로 바로 나갔나' }) cacheHit!: boolean;
  @ApiProperty({ nullable: true, type: Number }) latencyMs!: number | null;
  @ApiProperty({ description: '이 카드에서 나온 클릭 수' }) clicks!: number;
}

export class MessageDto {
  @ApiProperty() id!: string;

  @ApiProperty({ description: 'users.id. `/messages?userId=` 에 넣는 값', nullable: true, type: String })
  userId!: string | null;

  @ApiProperty({ example: '2026-12-19T03:21:07.120Z' }) createdAt!: string;
  @ApiProperty({ description: '발화 원문. 멘션만 온 경우 빈 문자열' }) utterance!: string;

  @ApiProperty({ enum: ['hotel', 'flight', 'attraction', 'none'] })
  domain!: string;

  @ApiProperty({ enum: MESSAGE_OUTCOMES })
  outcome!: string;

  @ApiProperty({ description: '알아들은 지역의 slug', nullable: true, type: String, example: 'osaka' })
  place!: string | null;

  @ApiProperty({
    type: MessageResultDto,
    nullable: true,
    description:
      '나간 추천 카드 요약. 검색이 아니거나, 검색인데 카드가 안 나갔으면(빈손·남이 찾는 중) null',
  })
  result!: MessageResultDto | null;
}

export class MessageListDto {
  @ApiProperty({ type: PeriodDto }) period!: PeriodDto;
  @ApiProperty({ type: [MessageDto], description: '최신순' }) items!: MessageDto[];
  @ApiProperty({ type: PaginationDto }) pagination!: PaginationDto;
}

export class MessageItemDto {
  @ApiProperty({ description: '0 이 첫 줄' }) position!: number;
  @ApiProperty() name!: string;
  @ApiProperty({ description: '호텔 1박가 / 항공권 총액 (원)', nullable: true, type: Number }) price!: number | null;
  @ApiProperty({ nullable: true, type: String, example: 'agoda' }) merchant!: string | null;
  @ApiProperty({ description: '원본 주소. 사용자는 /r/{clickId} → 제휴 링크로 갔다' }) url!: string;
  @ApiProperty() clicks!: number;
  @ApiProperty({ nullable: true, type: String }) firstClickedAt!: string | null;
  @ApiProperty({ nullable: true, type: String }) lastClickedAt!: string | null;
}

export class MessageRecommendationDto {
  @ApiProperty() id!: string;
  @ApiProperty() domain!: string;
  @ApiProperty({ nullable: true, type: String }) place!: string | null;
  @ApiProperty() provider!: string;
  @ApiProperty() itemCount!: number;
  @ApiProperty() cacheHit!: boolean;
  @ApiProperty({ nullable: true, type: Number }) latencyMs!: number | null;
  @ApiProperty() createdAt!: string;

  @ApiProperty({ type: [MessageItemDto], description: '관광지는 줄을 남기지 않아 빈 배열이다' })
  items!: MessageItemDto[];
}

export class MessageDetailDto extends MessageDto {
  @ApiProperty({ description: '카카오 채널별 익명 키의 앞 6글자 + … (전체 키는 내보내지 않는다)', nullable: true, type: String, example: 'a1B2c3…' })
  userKey!: string | null;

  @ApiProperty({ type: [MessageRecommendationDto] })
  recommendations!: MessageRecommendationDto[];
}

// ------------------------------------------------------------ 순위
export class TopItemDto {
  @ApiProperty({ enum: ['hotel', 'flight'], nullable: true, type: String }) domain!: string | null;
  @ApiProperty({ description: '지역 slug', nullable: true, type: String }) place!: string | null;
  @ApiProperty() name!: string;
  @ApiProperty({ nullable: true, type: String }) merchant!: string | null;
  @ApiProperty() impressions!: number;
  @ApiProperty() clicks!: number;
  @ApiProperty({ description: '%' }) ctr!: number;
  @ApiProperty({ description: '노출된 평균 줄 위치 (0 이 첫 줄)', example: 1.4 }) avgPosition!: number;
  @ApiProperty({ nullable: true, type: String }) lastClickedAt!: string | null;
}

export class TopItemsDto {
  @ApiProperty({ type: PeriodDto }) period!: PeriodDto;
  @ApiProperty({ type: [TopItemDto] }) items!: TopItemDto[];
  @ApiProperty({ type: PaginationDto }) pagination!: PaginationDto;
}

export class PositionDto {
  @ApiProperty({ description: '0 이 첫 줄' }) position!: number;
  @ApiProperty() impressions!: number;
  @ApiProperty() clicks!: number;
  @ApiProperty({ description: '%' }) ctr!: number;
}

export class PositionsDto {
  @ApiProperty({ type: PeriodDto }) period!: PeriodDto;
  @ApiProperty({ type: [PositionDto] }) items!: PositionDto[];
}

export class TopPlaceDto {
  @ApiProperty({ enum: ['hotel', 'flight', 'attraction'] }) domain!: string;
  @ApiProperty({ example: 'osaka' }) slug!: string;
  @ApiProperty({ description: '이름. 사전에 없으면 slug 그대로', example: '오사카' }) name!: string;
  @ApiProperty() searches!: number;
  @ApiProperty() users!: number;
}

export class TopPlacesDto {
  @ApiProperty({ type: PeriodDto }) period!: PeriodDto;
  @ApiProperty({ type: [TopPlaceDto] }) items!: TopPlaceDto[];
  @ApiProperty({ type: PaginationDto }) pagination!: PaginationDto;
}

export class TopUtteranceDto {
  @ApiProperty() utterance!: string;
  @ApiProperty({ enum: MESSAGE_OUTCOMES }) outcome!: string;
  @ApiProperty() count!: number;
  @ApiProperty() users!: number;
  @ApiProperty() lastAt!: string;
}

export class TopUtterancesDto {
  @ApiProperty({ type: PeriodDto }) period!: PeriodDto;
  @ApiProperty({ type: [TopUtteranceDto] }) items!: TopUtteranceDto[];
  @ApiProperty({ type: PaginationDto }) pagination!: PaginationDto;
}

export class TopUserDto {
  @ApiProperty({ description: 'users.id' }) id!: string;
  @ApiProperty({ description: '카카오 채널별 익명 키의 앞 6글자 + … (전체 키는 내보내지 않는다)', nullable: true, type: String, example: 'a1B2c3…' }) userKey!: string | null;
  @ApiProperty() messages!: number;
  @ApiProperty({ nullable: true, type: String }) firstSeenAt!: string | null;
  @ApiProperty() lastAt!: string;
}

export class TopUsersDto {
  @ApiProperty({ type: PeriodDto }) period!: PeriodDto;
  @ApiProperty({ type: [TopUserDto] }) items!: TopUserDto[];
  @ApiProperty({ type: PaginationDto }) pagination!: PaginationDto;
}
