import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { PaginationDto } from '../../common/pagination';

/**
 * 관리 화면이 주고받는 모양.
 *
 * **카드에 찍히는 값이 전부 여기 있다.** 평점·카테고리·입장료 칸이 없는 게 이
 * 도메인의 정체다 — 전부 남의 콘텐츠였고, 0009 에서 같이 걷어냈다.
 */

export class AttractionBody {
  @ApiPropertyOptional({
    description: '관광지 이름. 카드 제목에 그대로 나간다. PATCH 에서는 생략 가능',
    example: '오사카성',
  })
  name?: string;

  @ApiPropertyOptional({
    description:
      '도시 안에서의 위치. 카드 설명 한 줄이 이 값이다. ' +
      '⚠️ 도시 이름을 다시 쓰지 않는다 — 사용자는 이미 그 도시를 물어봤다',
    example: '주오구',
    nullable: true,
    // ⚠️ `string | null` 은 TS 메타데이터에 Object 로 남는다. 타입을 적지 않으면 명세에
    //    `object` 로 나가 관리 화면 타입 생성이 깨진다 (admin-spec 이 잡는다).
    type: String,
  })
  area?: string | null;

  @ApiPropertyOptional({
    description:
      '영문·현지 공식명. **카드에는 안 나간다 — 사진을 찾는 데만 쓴다.** ' +
      '위키미디어 커먼즈의 파일명은 거의 영문이라, 이 값이 없으면 사진을 거의 못 찾는다 ' +
      '(후쿠오카 실측: 없이 4/14, 있으면 11/14)',
    example: 'Osaka Castle',
    nullable: true,
    type: String,
  })
  nameEn?: string | null;

  @ApiPropertyOptional({
    description:
      '카드 썸네일. **https 여야 한다** — 카카오는 http 이미지를 그리지 않는다. ' +
      '비워두면 POST /images 가 위키미디어에서 찾아 채운다',
    example: 'https://example.com/osaka-castle.jpg',
    nullable: true,
    type: String,
  })
  imageUrl?: string | null;

  @ApiPropertyOptional({
    description: '노출 순서(0이 첫째). 빼면 목록 맨 뒤로 간다',
    example: 0,
  })
  rank?: number;
}

export class CreateAttractionBody extends AttractionBody {
  @ApiProperty({ description: '관광지 이름. 등록할 때는 필수다', example: '오사카성' })
  declare name: string;

  @ApiProperty({
    description:
      '도시 이름. 사전 표기·별칭·영문 슬러그 아무거나 된다 (오사카 / osaka / 오오사카). ' +
      '사전에 없는 지명이면 모델이 정규화해 새로 등록한다',
    example: '오사카',
  })
  city!: string;
}

/** PATCH 는 준 칸만 고친다. 안 준 칸은 그대로다 — null 은 "비움" 이라 다르다. */
export class UpdateAttractionBody extends AttractionBody {}

export class FillImagesBody {
  @ApiProperty({
    description: '사진이 빈 관광지를 채울 도시. 이름·별칭·슬러그 아무거나 (오사카 / osaka)',
    example: '오사카',
  })
  city!: string;
}

export class ReorderBody {
  @ApiProperty({
    description:
      '관광지 id 를 원하는 순서대로. 배열 위치가 곧 rank 다(0이 첫째). ' +
      '목록에 없는 id 는 순서가 그대로 남는다',
    example: [12, 9, 31],
    type: [Number],
  })
  ids!: number[];
}

// ------------------------------------------------------------ 응답
/**
 * 관리 화면이 **받는** 모양. 컨트롤러가 반환 타입으로 쓰므로 칸이 빠지면 컴파일이 깨진다.
 *
 * 목록·상세·등록·수정이 **같은 모양**을 돌려준다 — 화면이 목록 한 줄을 고친 뒤 받은
 * 값으로 그 줄을 그대로 바꿔 끼울 수 있다.
 */
export class AttractionDto {
  @ApiProperty({ example: 12 }) id!: number;
  @ApiProperty({ example: '오사카성' }) name!: string;
  @ApiProperty({ nullable: true, type: String, example: 'Osaka Castle', description: '사진 찾기에만 쓴다' })
  nameEn!: string | null;
  @ApiProperty({ nullable: true, type: String, example: '주오구' }) area!: string | null;
  @ApiProperty({ nullable: true, type: String }) imageUrl!: string | null;
  @ApiProperty({ nullable: true, type: String, description: '사진을 찾은 위키미디어 문서 (저작자 표시 단서)' })
  imageSource!: string | null;
  @ApiProperty({ description: '노출 순서 (0이 첫째)' }) rank!: number;

  @ApiProperty({
    enum: ['manual', 'ai'],
    description: '`ai` 면 모델이 채운 초안이다 — 검수 대상',
  })
  source!: string;

  @ApiProperty({ example: 3 }) cityId!: number;
  @ApiProperty({ example: '오사카' }) city!: string;
  @ApiProperty({ nullable: true, type: String, example: 'JP' }) countryCode!: string | null;
  @ApiProperty({ example: '일본', description: '나라를 모르면 "나라 미상"' }) country!: string;
  @ApiProperty({ description: '누적 노출 수 (등록 이후 전부)' }) impressions!: number;
  @ApiProperty({ description: '누적 클릭 수 (등록 이후 전부)' }) clicks!: number;
  @ApiProperty({ nullable: true, type: String }) lastClickedAt!: string | null;
  @ApiProperty() createdAt!: string;
  @ApiProperty() updatedAt!: string;
}

export class AttractionPageDto {
  @ApiProperty({ type: [AttractionDto], description: '도시 이름 → 노출 순서 → 이름' }) items!: AttractionDto[];
  @ApiProperty({ type: PaginationDto }) pagination!: PaginationDto;
}

export class AttractionCountryDto {
  @ApiProperty({
    nullable: true,
    type: String,
    example: 'JP',
    description: '`?country=` 에 넘길 값. null 은 나라를 모르는 도시 묶음 — 그때는 `none` 을 넘긴다',
  })
  code!: string | null;
  @ApiProperty({ example: '일본' }) name!: string;
  @ApiProperty({ description: '관광지가 있는 도시 수' }) cities!: number;
  @ApiProperty({ description: '등록된 관광지 수' }) total!: number;
  @ApiProperty({ description: '그중 모델이 채운 수' }) ai!: number;
}

export class AttractionCountryListDto {
  @ApiProperty({ type: [AttractionCountryDto], description: '관광지가 많은 나라부터' })
  items!: AttractionCountryDto[];
}

export class AttractionCityDto {
  @ApiProperty({ example: 3 }) id!: number;
  @ApiProperty({ example: '오사카' }) name!: string;
  @ApiProperty({ example: 'osaka' }) slug!: string;
  @ApiProperty({ nullable: true, type: String, example: 'JP' }) countryCode!: string | null;
  @ApiProperty({ description: '등록된 관광지 수' }) total!: number;
  @ApiProperty({ description: '그중 모델이 채운 수 (검수 대상)' }) ai!: number;
}

export class AttractionCityPageDto {
  @ApiProperty({ type: [AttractionCityDto] }) items!: AttractionCityDto[];
  @ApiProperty({ type: PaginationDto }) pagination!: PaginationDto;
}

export class OrderCityDto {
  @ApiProperty({ example: 3 }) id!: number;
  @ApiProperty({ example: '오사카' }) name!: string;
  @ApiProperty({ example: 'osaka' }) slug!: string;
}

export class AttractionOrderItemDto {
  @ApiProperty() id!: number;
  @ApiProperty() name!: string;
  @ApiProperty({ nullable: true, type: String }) area!: string | null;
  @ApiProperty({ nullable: true, type: String }) imageUrl!: string | null;
  @ApiProperty({ description: '노출 순서 값 (0이 첫째). 같은 값이면 이름순' }) rank!: number;
  @ApiProperty({ enum: ['manual', 'ai'] }) source!: string;

  @ApiProperty({ description: '카드에 나가는가. 최대 개수(cardLimit)를 넘으면 false' })
  shown!: boolean;
  @ApiProperty({ nullable: true, type: Number, description: '카드에서 몇 번째인가 (1부터). 안 나가면 null' })
  position!: number | null;
  @ApiProperty({
    nullable: true,
    type: Number,
    description: '몇 번째 카드에 들어가는가 (1부터). 첫 카드 다음은 "더 보기" 를 눌러야 보인다',
  })
  cardPage!: number | null;
  @ApiProperty({ description: '사진이 실제로 그려지는가. http 주소·빈 값이면 false (카카오가 http 를 안 그린다)' })
  imageShown!: boolean;
}

export class AttractionOrderDto {
  @ApiProperty({ type: OrderCityDto }) city!: OrderCityDto;
  @ApiProperty({ description: '한 번 검색에 나가는 최대 개수 (RESULT_MAX_ITEMS)', example: 20 })
  cardLimit!: number;
  @ApiProperty({ description: '카드 한 장에 들어가는 줄 수', example: 5 }) pageSize!: number;
  @ApiProperty({ description: '등록된 수' }) total!: number;
  @ApiProperty({ description: '그중 실제로 나가는 수' }) shownCount!: number;
  @ApiProperty({
    type: [AttractionOrderItemDto],
    description: '등록된 것 **전부**를 노출 순서대로. 안 나가는 것도 끝에 shown=false 로 붙는다',
  })
  items!: AttractionOrderItemDto[];
}

export class AttractionPeriodItemDto {
  @ApiProperty() id!: number;
  @ApiProperty() name!: string;
  @ApiProperty({ nullable: true, type: String }) area!: string | null;
  @ApiProperty() cityId!: number;
  @ApiProperty() city!: string;
  @ApiProperty({ nullable: true, type: String, example: 'JP' }) countryCode!: string | null;
  @ApiProperty({ example: '일본' }) country!: string;
  @ApiProperty({ description: '기간 안의 노출 수' }) impressions!: number;
  @ApiProperty({ description: '기간 안의 클릭 수 (누른 날 기준)' }) clicks!: number;
  @ApiProperty({ description: '%' }) ctr!: number;
  @ApiProperty({ nullable: true, type: String, description: '마지막 클릭 (기간과 무관한 누적값)' })
  lastClickedAt!: string | null;
}

export class AttractionPeriodDto {
  @ApiProperty({ example: '2026-12-13', description: '서울 날짜 (포함)' }) from!: string;
  @ApiProperty({ example: '2026-12-19', description: '서울 날짜 (포함)' }) to!: string;
  @ApiProperty({
    nullable: true,
    type: String,
    example: 'JP',
    description: '거른 나라 코드. 안 주면 null (전체), 나라 모름이면 "none"',
  })
  country!: string | null;
  @ApiProperty({ nullable: true, type: String, description: '안 주면 null (전체)' }) city!: string | null;
  @ApiProperty({ type: [AttractionPeriodItemDto], description: '많이 눌린 순 → 노출 순' })
  items!: AttractionPeriodItemDto[];
  @ApiProperty({ type: PaginationDto }) pagination!: PaginationDto;
}

export class AttractionDayDto {
  @ApiProperty({ example: '2026-12-19', description: '서울 날짜' }) day!: string;
  @ApiProperty() impressions!: number;
  @ApiProperty() clicks!: number;
  @ApiProperty({ description: '%' }) ctr!: number;
}

export class AttractionTotalsDto {
  @ApiProperty() impressions!: number;
  @ApiProperty() clicks!: number;
  @ApiProperty({ description: '%' }) ctr!: number;
}

export class AttractionDailyDto {
  @ApiProperty() id!: number;
  @ApiProperty() name!: string;
  @ApiProperty() city!: string;
  @ApiProperty({ example: '2026-12-13' }) from!: string;
  @ApiProperty({ example: '2026-12-19' }) to!: string;
  @ApiProperty({ type: AttractionTotalsDto, description: '기간 합계' }) totals!: AttractionTotalsDto;
  @ApiProperty({ type: [AttractionDayDto], description: '기간의 모든 날. 기록이 없는 날은 0' })
  days!: AttractionDayDto[];
}

export class DeletedDto {
  @ApiProperty({ example: 1 }) deleted!: number;
}

export class MovedDto {
  @ApiProperty({ description: '순서를 고친 행 수', example: 12 }) moved!: number;
}

export class FillImagesDto {
  @ApiProperty({ example: '오사카' }) city!: string;
  @ApiProperty({ description: '이번에 채운 수' }) filled!: number;
  @ApiProperty({ description: '찾지 못해 비어 있는 수' }) missing!: number;
}
