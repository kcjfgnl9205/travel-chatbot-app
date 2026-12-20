import { ApiProperty } from '@nestjs/swagger';

import { PaginationDto } from '../../common/pagination';

export class AdminUserDto {
  @ApiProperty({ description: 'users.id. `/analytics/messages?userId=` 에 넣으면 이 사람의 대화가 나온다' })
  id!: string;

  @ApiProperty({
    nullable: true,
    type: String,
    example: 'a1B2c3…',
    description: '카카오 사용자 키의 **앞 6글자 + …** . 키 전체는 관리 화면에 내보내지 않는다',
  })
  userKey!: string | null;

  @ApiProperty({ description: '처음 말을 건 시각 (UTC)' }) firstSeenAt!: string;
  @ApiProperty({ description: '마지막으로 말을 건 시각 (UTC)' }) lastSeenAt!: string;
  @ApiProperty({ description: '보낸 메시지 수 (= 이 사람의 messages 줄 수)' }) messageCount!: number;
}

export class AdminUserPageDto {
  @ApiProperty({ type: [AdminUserDto] }) items!: AdminUserDto[];
  @ApiProperty({ type: PaginationDto }) pagination!: PaginationDto;
}

export class AdminUserLastUtteranceDto {
  @ApiProperty({ example: '오사카 호텔 추천해줘' }) utterance!: string;
  @ApiProperty() createdAt!: string;
}

export class AdminUserDetailDto extends AdminUserDto {
  @ApiProperty({
    type: 'object',
    additionalProperties: { type: 'number' },
    example: { hotel: 12, attraction: 4, flight: 2, none: 3 },
    description: '무엇을 물었나 — 메시지 수를 종류별로. `none` 은 검색까지 안 간 말(도움말·못 알아들음 등)',
  })
  domains!: Record<string, number>;

  @ApiProperty({ description: '받은 추천 카드 수' }) recommendations!: number;
  @ApiProperty({ description: '그 카드에서 누른 횟수 (호텔·항공권 줄 클릭 합)' }) clicks!: number;

  @ApiProperty({ type: AdminUserLastUtteranceDto, nullable: true, description: '마지막으로 한 말' })
  lastUtterance!: AdminUserLastUtteranceDto | null;
}
