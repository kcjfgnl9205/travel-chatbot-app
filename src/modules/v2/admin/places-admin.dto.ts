import { ApiProperty } from '@nestjs/swagger';

import { ATTRACTION_COLUMNS, PLACE_COLUMNS, STAY_COLUMNS } from './resources';
import { bodyClass, listClass, responseClass } from './resource';

export const PlaceDto = responseClass('V2PlaceDto', PLACE_COLUMNS);
export const PlaceListDto = listClass('V2PlaceListDto', PlaceDto);
export const PlaceCreateBody = bodyClass('V2PlaceCreateBody', PLACE_COLUMNS, 'create');
export const PlaceUpdateBody = bodyClass('V2PlaceUpdateBody', PLACE_COLUMNS, 'update');
export const StayDto = responseClass('V2StayDetailDto', STAY_COLUMNS);
export const StayBody = bodyClass('V2StayDetailBody', STAY_COLUMNS, 'create');
export const AttractionDto = responseClass('V2AttractionDetailDto', ATTRACTION_COLUMNS);
export const AttractionBody = bodyClass('V2AttractionDetailBody', ATTRACTION_COLUMNS, 'create');

export class V2PlaceHourDto {
  @ApiProperty({ description: '요일. 0=일 … 6=토', minimum: 0, maximum: 6, example: 1 })
  dayOfWeek!: number;
  @ApiProperty({ description: '여는 시각 HH:MM. 둘 다 null 이면 그날 휴무', nullable: true, example: '09:00', type: String })
  open!: string | null;
  @ApiProperty({ description: '닫는 시각 HH:MM. 24시간이면 00:00~24:00', nullable: true, example: '21:00', type: String })
  close!: string | null;
}

export class V2PlaceHoursBody {
  @ApiProperty({
    type: [V2PlaceHourDto],
    description: '요일마다 한 줄. 보낸 요일만 남는다 — 빠진 요일은 "모름" 이다. 브레이크타임은 장소 details.breakTime 에.',
  })
  hours!: V2PlaceHourDto[];
}

export class V2PlaceTagDto {
  @ApiProperty({ description: '태그 id', example: 1 })
  tagId!: number;
  @ApiProperty({ description: '태그 종류', example: 'COMPANION' })
  type!: string;
  @ApiProperty({ description: '태그 이름', example: '연인' })
  name!: string;
  @ApiProperty({ description: '0.3 초과 ~ 1', example: 0.9 })
  score!: number;
  @ApiProperty({ enum: ['LLM', 'MANUAL', 'API'], description: 'MANUAL 은 다시 생성해도 유지된다' })
  source!: string;
  @ApiProperty({ description: '마지막으로 고친 시각 (UTC)', format: 'date-time', type: String })
  updatedAt!: string;
}

export class V2PlaceTagInput {
  @ApiProperty({ description: '태그 id', example: 1 })
  tagId!: number;
  @ApiProperty({ description: '0.3 초과 ~ 1 (0.9~1 가장 먼저 추천, 0.7~0.8 잘 어울림, 0.4~0.6 무난)', example: 0.9 })
  score!: number;
  @ApiProperty({ enum: ['LLM', 'MANUAL', 'API'], required: false, description: '기본 MANUAL' })
  source?: string;
}

export class V2PlaceTagsBody {
  @ApiProperty({ type: [V2PlaceTagInput], description: '태그 전체. 보낸 것만 남는다' })
  tags!: V2PlaceTagInput[];
}

export class V2PlaceFacilityDto {
  @ApiProperty({ description: '시설 id', example: 1 })
  facilityId!: number;
  @ApiProperty({ description: '시설 이름', example: '수영장' })
  name!: string;
  @ApiProperty({ enum: ['YES', 'NO', 'UNKNOWN'] })
  status!: string;
  @ApiProperty({ enum: ['MANUAL', 'API'] })
  source!: string;
  @ApiProperty({ format: 'date-time', type: String })
  updatedAt!: string;
}

export class V2PlaceFacilityInput {
  @ApiProperty({ description: '시설 id', example: 1 })
  facilityId!: number;
  @ApiProperty({ enum: ['YES', 'NO', 'UNKNOWN'], description: '확인된 값만 YES·NO. 추측은 넣지 않는다' })
  status!: string;
}

export class V2PlaceFacilitiesBody {
  @ApiProperty({ type: [V2PlaceFacilityInput], description: '시설 전체. 보낸 것만 남는다' })
  facilities!: V2PlaceFacilityInput[];
}

export class V2PlaceLinkDto {
  @ApiProperty() id!: number;
  @ApiProperty({ example: 'trip' }) merchant!: string;
  @ApiProperty() url!: string;
  @ApiProperty() isActive!: boolean;
  @ApiProperty({ nullable: true, type: String, format: 'date-time' }) checkedAt!: string | null;
}

export class V2PlaceEmbeddingDto {
  @ApiProperty({ example: 'text-embedding-3-small' }) model!: string;
  @ApiProperty({ description: '임베딩을 만든 문장' }) sourceTxt!: string;
  @ApiProperty({ format: 'date-time', type: String }) createdAt!: string;
  @ApiProperty({ description: '장소·태그·시설이 임베딩보다 나중에 바뀌었다 — 다시 만들어야 한다' })
  stale!: boolean;
}

export class V2PlaceDetailDto {
  @ApiProperty({ type: PlaceDto }) place!: object;
  @ApiProperty({ type: StayDto, nullable: true }) stay!: object | null;
  @ApiProperty({ type: AttractionDto, nullable: true }) attraction!: object | null;
  @ApiProperty({ type: [V2PlaceHourDto] }) hours!: V2PlaceHourDto[];
  @ApiProperty({ type: [V2PlaceTagDto] }) tags!: V2PlaceTagDto[];
  @ApiProperty({ type: [V2PlaceFacilityDto] }) facilities!: V2PlaceFacilityDto[];
  @ApiProperty({ type: [V2PlaceLinkDto] }) links!: V2PlaceLinkDto[];
  @ApiProperty({ description: '객실 종류 수 (`/room-types?placeId=`)' }) roomCount!: number;
  @ApiProperty({ type: V2PlaceEmbeddingDto, nullable: true, description: '지금 설정된 모델의 임베딩' })
  embedding!: V2PlaceEmbeddingDto | null;
}

export class V2GeneratedTagsDto {
  @ApiProperty({ type: [V2PlaceTagDto], description: '생성 후 장소의 태그 전체 (MANUAL 포함)' })
  tags!: V2PlaceTagDto[];
  @ApiProperty({ type: V2PlaceEmbeddingDto, nullable: true, description: '다시 만든 임베딩. 실패하면 null' })
  embedding!: V2PlaceEmbeddingDto | null;
  @ApiProperty({ nullable: true, type: String, description: '임베딩을 못 만든 이유' })
  embeddingError!: string | null;
}

export class V2EmbeddingFailDto {
  @ApiProperty({ description: '장소 id' }) id!: number;
  @ApiProperty({ description: '실패 이유' }) error!: string;
}

export class V2EmbeddingFillDto {
  @ApiProperty({ type: [Number], description: '만든 장소 id' }) done!: number[];
  @ApiProperty({ type: [V2EmbeddingFailDto], description: '실패한 장소와 이유' })
  failed!: V2EmbeddingFailDto[];
  @ApiProperty({ description: '아직 임베딩이 없는 장소 수 (이번 호출 뒤)' }) remaining!: number;
}

export class V2RegionTagDto {
  @ApiProperty() tagId!: number;
  @ApiProperty() type!: string;
  @ApiProperty() name!: string;
  @ApiProperty() score!: number;
  @ApiProperty({ enum: ['LLM', 'MANUAL', 'API'] }) source!: string;
  @ApiProperty({ format: 'date-time', type: String }) updatedAt!: string;
}

export class V2RegionTagsDto {
  @ApiProperty({ type: [V2RegionTagDto] }) tags!: V2RegionTagDto[];
}

// ---------------------------------------------------------------- 장소 채우기 (11장)
export class V2FillDroppedDto {
  @ApiProperty({ description: '모델이 낸 이름' }) name!: string;
  @ApiProperty({ description: '왜 안 들어갔나 (예: 카카오 로컬에서 못 찾았다)' }) reason!: string;
}

export class V2FillResultDto {
  @ApiProperty() regionId!: number;
  @ApiProperty() regionName!: string;
  @ApiProperty({ description: '종류 코드 (ATTRACTION, BEACH)' }) category!: string;
  @ApiProperty({ description: '모델이 낸 수' }) found!: number;
  @ApiProperty({ description: '실제로 들어간 수' }) saved!: number;
  @ApiProperty({ type: [V2FillDroppedDto], description: '빠진 후보와 이유' })
  dropped!: V2FillDroppedDto[];
  @ApiProperty({ description: '이번엔 아무것도 안 했다 (다른 서버가 돌고 있거나 최근에 끝냈다)' })
  skipped!: boolean;
}

export class V2FillRunDto {
  @ApiProperty({ type: [V2FillResultDto] }) results!: V2FillResultDto[];
  @ApiProperty({ description: '아직 안 채운 지역 수 (이번 호출 뒤). 0 이 될 때까지 다시 부른다' })
  remaining!: number;
}

export class V2FillStatusDto {
  @ApiProperty({ description: '종류 코드' }) category!: string;
  @ApiProperty({ description: '채울 수 있는 지역 수 (시·군과 여행 동네만)' }) regions!: number;
  @ApiProperty({ description: '끝낸 지역 수' }) done!: number;
  @ApiProperty({ description: '아직 안 끝낸 지역 수' }) remaining!: number;
  @ApiProperty({ description: '그 종류로 등록된 장소 수' }) places!: number;
}

export class V2FillBody {
  @ApiProperty({ description: '지역 id. 시·군(CITY)과 여행 동네(DISTRICT)만 된다', example: 1 })
  regionId!: number;
  @ApiProperty({ description: '종류 코드', enum: ['ATTRACTION', 'BEACH'], example: 'ATTRACTION' })
  category!: string;
}
