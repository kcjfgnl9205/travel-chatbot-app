import { ApiProperty } from '@nestjs/swagger';

export class BotMessagePlaceholderDto {
  @ApiProperty({ example: '대상', description: '문구에 `{대상}` 처럼 쓴다' }) name!: string;
  @ApiProperty({ example: "찾는 것. 예: '오사카 호텔', '서울→오사카 항공권'" }) description!: string;
  @ApiProperty({ example: '서울→오사카 항공권', description: '미리보기에 채우는 예시 값' }) sample!: string;
}

export class BotMessageDto {
  @ApiProperty({ example: 'search.started', description: '고칠 때 주소에 쓰는 키' }) key!: string;
  @ApiProperty({ example: '검색 상황', description: '화면에서 묶어 보여줄 이름' }) group!: string;
  @ApiProperty({ example: '검색 시작' }) label!: string;
  @ApiProperty({ example: '처음 묻는 검색이라 결과를 만드는 중일 때', description: '언제 나가나' }) when!: string;

  @ApiProperty({
    nullable: true,
    type: String,
    description: '고칠 때 지켜야 할 것 — 예전에 이 문구가 문제를 일으켰던 이유. 편집 화면에 꼭 보여준다',
  })
  caution!: string | null;

  @ApiProperty({ example: '말풍선', description: '문구가 들어가는 자리' }) format!: string;
  @ApiProperty({ example: 1000, description: '예시 값으로 채웠을 때의 최대 글자 수' }) maxLength!: number;

  @ApiProperty({ type: [BotMessagePlaceholderDto], description: '쓸 수 있는 빈칸. 비어 있으면 빈칸 없는 문구다' })
  placeholders!: BotMessagePlaceholderDto[];

  @ApiProperty({
    type: 'array',
    items: { type: 'array', items: { type: 'string' } },
    example: [['대상', '대상을']],
    description: '꼭 들어가야 하는 빈칸. 안쪽 목록마다 그중 하나는 있어야 한다',
  })
  required!: string[][];

  @ApiProperty({ description: '지금 쓰는 문구 (빈칸 그대로)' }) text!: string;
  @ApiProperty({ description: '기본 문구. 되돌리면 이 문구가 된다' }) defaultText!: string;
  @ApiProperty({ description: '관리 화면에서 고친 문구를 쓰는 중인가' }) customized!: boolean;
  @ApiProperty({ description: '지금 문구를 예시 값으로 채운 모양' }) preview!: string;

  @ApiProperty({ nullable: true, type: String, description: '마지막으로 고친 사람 (계정 이메일 또는 X-Debug-Token)' })
  updatedBy!: string | null;

  @ApiProperty({ nullable: true, type: String, description: '마지막으로 고친 시각 (UTC)' })
  updatedAt!: string | null;
}

export class BotMessageListDto {
  @ApiProperty({ type: [BotMessageDto] }) items!: BotMessageDto[];
}

export class BotMessageBody {
  @ApiProperty({
    example: '{대상을} 찾고 있어요.\n정리가 끝나면 바로 보여드릴게요.',
    description: '새 문구. 줄바꿈은 \\n. 빈칸은 `{이름}`',
  })
  text!: string;
}

export class BotMessagePreviewDto {
  @ApiProperty({ description: '예시 값으로 채운 모양' }) preview!: string;
  @ApiProperty({ description: '예시 값으로 채웠을 때의 글자 수' }) length!: number;
  @ApiProperty({ example: 1000 }) maxLength!: number;
}
