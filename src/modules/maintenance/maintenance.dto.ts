import { ApiProperty } from '@nestjs/swagger';

/**
 * 초기화 요청.
 *
 * ⚠️ **토큰만으로는 못 지우게 한다.** 토큰은 진단·관리 API 와 공유라 이미 손에 들고
 *    있는 경우가 많고, 이 경로는 되돌릴 수 없다. DB 이름을 손으로 적게 해서
 *    "다른 일 하다가 실수로" 와 "지우려고 왔다" 를 가른다 —
 *    `GET /api/v1/admin/reset` 이 그 값을 알려준다.
 */
export class ResetBody {
  @ApiProperty({
    description:
      '`MYSQL_DATABASE` 값을 그대로 적는다. 다르면 **아무것도 지우지 않고** 400 이다. ' +
      '`GET /api/v1/admin/reset` 의 `database` 가 이 값이다',
    example: 'travel',
  })
  confirm!: string;
}

const COUNTS = { type: 'object', additionalProperties: { type: 'integer' } } as const;

/** 미리보기 응답. 컨트롤러가 반환 타입으로 써서 서비스 모양과 어긋나면 컴파일이 깨진다. */
export class ResetPreviewDto {
  @ApiProperty({ description: 'POST 의 confirm 에 그대로 적을 값 (MYSQL_DATABASE)', example: 'travel' })
  database!: string;

  @ApiProperty({ ...COUNTS, description: '비울 테이블의 현재 행 수', example: { messages: 120, users: 30 } })
  clears!: Record<string, number>;

  @ApiProperty({ ...COUNTS, description: '그대로 둘 테이블의 현재 행 수', example: { places: 112, attractions: 2287 } })
  preserves!: Record<string, number>;

  @ApiProperty({ description: 'clears 의 합' })
  total!: number;
}

export class ResetResultDto extends ResetPreviewDto {
  @ApiProperty({ ...COUNTS, description: '실제로 지운 행 수' })
  cleared!: Record<string, number>;

  @ApiProperty({ description: '프로세스 안의 캐시도 비웠나. 항상 true' })
  memoryCleared!: boolean;

  @ApiProperty()
  elapsedMs!: number;
}
