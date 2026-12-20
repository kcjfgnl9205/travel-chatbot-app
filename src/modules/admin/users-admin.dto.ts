import { ApiProperty } from '@nestjs/swagger';

import { PaginationDto } from '../../common/pagination';

export class AdminUserDto {
  @ApiProperty({
    description: '사용자 id (users.id). `/analytics/messages?userId=` 에 넣으면 이 사람의 대화가 나온다',
    example: '3f2a9c1e-8b7d-4e6f-9a01-2c3d4e5f6a7b',
  })
  id!: string;

  @ApiProperty({ description: '보낸 메시지 수 (= 이 사람의 messages 줄 수)', example: 21 }) messageCount!: number;
  @ApiProperty({ description: '처음 대화한 시각 (UTC)' }) firstSeenAt!: string;
  @ApiProperty({ description: '마지막으로 대화한 시각 (UTC)' }) lastSeenAt!: string;
}

export class AdminUserPageDto {
  @ApiProperty({ type: [AdminUserDto] }) items!: AdminUserDto[];
  @ApiProperty({ type: PaginationDto }) pagination!: PaginationDto;
}

export class AdminUserDetailDto extends AdminUserDto {
  @ApiProperty({
    type: 'object',
    additionalProperties: { type: 'number' },
    example: { hotel: 12, attraction: 4, flight: 2, none: 3 },
    description:
      '무엇을 물었나 — 메시지 수를 종류별로. 합은 보통 messageCount 와 같다.\n\n' +
      '· `hotel` · `flight` · `attraction`: 그 검색을 하려던 말 (되묻기에 답한 말 포함)\n' +
      '· `none`: 검색과 상관없는 말 — 여행과 무관하거나 알아듣지 못한 말, 멘션만 보낸 빈 말(사용 안내)',
  })
  domains!: Record<string, number>;

  @ApiProperty({
    description: '받은 검색 결과 카드 수 (호텔·항공권·관광지 목록. "더 보기" 도 한 장씩)',
  })
  recommendations!: number;

  @ApiProperty({ description: '그 카드에서 누른 횟수 (호텔·항공권 줄 클릭 합. 관광지 클릭은 사람별로 남지 않아 빠진다)' })
  clicks!: number;
}
