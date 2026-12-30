import { ApiProperty } from '@nestjs/swagger';

import { IMPORT_CATEGORIES } from '../ai/place-fill.service';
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
  @ApiProperty({ description: '종류 코드 (ATTRACTION, BEACH, RESTAURANT, CAFE)' }) category!: string;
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

export class V2FillLogDeletedDto {
  @ApiProperty({ description: '지운 기록 줄 수 (조건별로 여러 줄일 수 있다)' }) deleted!: number;
}

export class V2ImageMissingDto {
  @ApiProperty({ description: '장소 id' }) id!: number;
  @ApiProperty({ description: '장소 이름' }) name!: string;
}

export class V2ImageFillDto {
  @ApiProperty({ description: '사진을 넣은 장소 수' }) filled!: number;
  @ApiProperty({ type: [V2ImageMissingDto], description: '사진을 못 찾은 장소. 관리 화면에서 직접 넣는다' })
  missing!: V2ImageMissingDto[];
  @ApiProperty({ type: Number, nullable: true, description: '다음 호출의 afterId. 끝까지 봤으면 null' })
  nextAfterId!: number | null;
}

// ---------------------------------------------------------------- 인기 순위
export class V2RerankBody {
  @ApiProperty({ description: '시·군 id. 동네를 주면 그 위 시·군으로 올려 잡는다', required: false, example: 3 })
  regionId?: number;
  @ApiProperty({ description: '지역 이름 (regionId 대신)', required: false, example: '강릉' })
  regionName?: string;
  @ApiProperty({
    description: '함께 줄 세울 종류. 비우면 관광지·바다 (같이 나가는 것은 같이 센다)',
    required: false,
    isArray: true,
    enum: IMPORT_CATEGORIES,
    example: ['ATTRACTION', 'BEACH'],
  })
  categories?: string[];
}

export class V2RerankPlaceDto {
  @ApiProperty({ description: '장소 id' }) id!: number;
  @ApiProperty({ description: '장소 이름' }) name!: string;
  @ApiProperty({ description: '종류 코드' }) category!: string;
  @ApiProperty({ description: '그 장소가 들어 있는 지역' }) regionName!: string;
  @ApiProperty({ description: '다시 매긴 인기도 (1등 1.0)' }) popularity!: number;
}

export class V2RerankDto {
  @ApiProperty({ description: '실제로 줄 세운 시·군 id' }) regionId!: number;
  @ApiProperty() regionName!: string;
  @ApiProperty({ type: [String], description: '함께 센 종류' }) categories!: string[];
  @ApiProperty({ description: '줄 세운 장소 수' }) total!: number;
  @ApiProperty({ description: '모델이 자리를 정해 준 수. total 보다 적으면 나머지는 원래 순서로 뒤에 붙었다' })
  ordered!: number;
  @ApiProperty({ description: '저장하지 않고 순서만 봤다' }) dryRun!: boolean;
  @ApiProperty({ type: [V2RerankPlaceDto], description: '새 순서. 1등이 맨 앞' })
  places!: V2RerankPlaceDto[];
}

export class V2FillBody {
  @ApiProperty({ description: '지역 id. 시·군(CITY)과 여행 동네(DISTRICT)만 된다', example: 1 })
  regionId!: number;
  @ApiProperty({ description: '종류 코드', enum: ['ATTRACTION', 'BEACH'], example: 'ATTRACTION' })
  category!: string;
}

export class V2ImportCenterBody {
  @ApiProperty({ description: '위도' }) lat!: number;
  @ApiProperty({ description: '경도' }) lng!: number;
}

export class V2ImportTagBody {
  @ApiProperty({ description: '`v2_tags` 에 있는 이름', example: '조용한' }) name!: string;
  @ApiProperty({ description: '0~1. 0.3 이하는 저장하지 않는다', example: 0.8 }) score!: number;
}

export class V2ImportPlaceBody {
  @ApiProperty({ description: '한국인이 지도에서 검색할 표준 표기', example: '오죽헌' }) name!: string;
  @ApiProperty({ nullable: true, type: String, description: '현지어 표기 (大阪城). 모르면 null' })
  nameLocal!: string | null;
  @ApiProperty({ required: false, nullable: true, type: String, description: '영문 표기 (Osaka Castle). 썸네일을 찾는 데 쓴다 — 없으면 사진이 거의 안 붙는다' })
  nameEn?: string | null;
  @ApiProperty({ nullable: true, type: String, description: '지역 안에서의 위치 (죽헌동, 난바)' })
  area!: string | null;
  @ApiProperty({ nullable: true, type: String, description: '어떤 곳인지 한 줄. 60자 이내' })
  description!: string | null;
  @ApiProperty({ required: false, enum: ['NATURE', 'HISTORY', 'MUSEUM', 'THEMEPARK', 'VIEWPOINT', 'ETC'], description: '관광지만. 비우면 ETC' })
  attractionType?: string;
  @ApiProperty({ nullable: true, type: Number, description: '1인 입장료(원). 무료면 0, 모르면 null' })
  admissionFee!: number | null;
  @ApiProperty({ nullable: true, type: Boolean }) needBooking!: boolean | null;
  @ApiProperty({ nullable: true, type: String, description: '가기 좋은 때 (일출, 노을)' })
  bestTime!: string | null;
  @ApiProperty({ nullable: true, type: Boolean, description: '실내면 true' }) indoor!: boolean | null;
  @ApiProperty({ nullable: true, type: Number, description: '보통 머무는 시간(분)' }) stayMinutes!: number | null;
  @ApiProperty({ required: false, nullable: true, type: Number, minimum: 1, maximum: 4, description: '맛집·카페만. 1(저렴)~4(고가), 그 지역 물가 기준' })
  priceLevel?: number | null;
  @ApiProperty({ required: false, type: [String], description: '맛집·카페만. 대표메뉴 최대 5개', example: ['순두부전골'] })
  menu?: string[];
  @ApiProperty({ description: '위도. ⚠️ 국내는 카카오 로컬이 확인한 값으로 덮어쓴다' }) lat!: number;
  @ApiProperty({ description: '경도' }) lng!: number;
  @ApiProperty({ type: [V2ImportTagBody], description: '느낌 태그. `v2_tags` 에 있는 이름만, 한 곳에 5~10개' })
  tags!: V2ImportTagBody[];
}

export class V2ImportBody {
  @ApiProperty({ required: false, description: '지역 id. 없으면 regionName 으로 찾는다', example: 3 })
  regionId?: number;
  @ApiProperty({ required: false, description: '지역 이름·별칭 (강릉). 오타 교정까지 같은 규칙', example: '강릉' })
  regionName?: string;
  @ApiProperty({ description: '종류 코드', enum: IMPORT_CATEGORIES, example: 'ATTRACTION' })
  category!: string;
  @ApiProperty({
    required: false,
    type: V2ImportCenterBody,
    description: '지역 중심 좌표. **해외에서만 쓴다** — 여기서 멀면 버린다. 없으면 거리로 거르지 않는다',
  })
  center?: V2ImportCenterBody | null;
  @ApiProperty({ type: [V2ImportPlaceBody], description: `한 지역 몫. 최대 ${100}곳` })
  places!: V2ImportPlaceBody[];
}

export class V2SuggestResolvedDto {
  @ApiProperty({ description: '카카오가 들고 있는 상호 (국내)' }) name!: string;
  @ApiProperty({ nullable: true, type: String }) address!: string | null;
  @ApiProperty() lat!: number;
  @ApiProperty() lng!: number;
  @ApiProperty({ description: 'kakao · ai' }) source!: string;
  @ApiProperty({ nullable: true, type: String, description: '카카오 장소 id' }) sourceId!: string | null;
}

export class V2SuggestItemDto {
  @ApiProperty({ type: V2ImportPlaceBody, description: 'places/import 의 한 줄 그대로. 고른 것만 그대로 돌려보낸다' })
  place!: V2ImportPlaceBody;
  @ApiProperty({ enum: ['OK', 'DUPLICATE', 'DROPPED'], description: 'OK 넣을 수 있다 · DUPLICATE 이미 있다 · DROPPED 확인 못 했다' })
  status!: string;
  @ApiProperty({ nullable: true, type: String, description: 'OK 가 아닌 이유' }) reason!: string | null;
  @ApiProperty({ type: V2SuggestResolvedDto, nullable: true }) resolved!: V2SuggestResolvedDto | null;
}

export class V2SuggestDto {
  @ApiProperty() regionId!: number;
  @ApiProperty() regionName!: string;
  @ApiProperty() category!: string;
  @ApiProperty({ type: V2ImportCenterBody, nullable: true, description: '해외면 import 에 그대로 같이 보낸다' })
  center!: V2ImportCenterBody | null;
  @ApiProperty({ type: [V2SuggestItemDto], description: '뽑힌 후보 전부. 버려질 것도 이유를 달아 들어 있다' })
  candidates!: V2SuggestItemDto[];
}

export class V2SuggestBody {
  @ApiProperty({ required: false, description: '지역 id', example: 3 }) regionId?: number;
  @ApiProperty({ required: false, description: '지역 이름 (강릉)', example: '강릉' }) regionName?: string;
  @ApiProperty({ description: '종류 코드', enum: ['ATTRACTION', 'BEACH'], example: 'ATTRACTION' }) category!: string;
}
