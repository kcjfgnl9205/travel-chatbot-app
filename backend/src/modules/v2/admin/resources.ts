import { ColumnDef, ResourceDef, lookupName } from './resource';

/**
 * v2 관리 API 가 여는 표 전부. 경로는 `/api/v2/admin/{path}`.
 *
 * - `full`        : 목록 · 하나 · 등록 · 수정 · 삭제
 * - `read-delete` : 목록 · 하나 · 삭제 (기록·캐시 — 사람이 만들지 않는다)
 * - `read`        : 목록 · 하나 (기록)
 *
 * 장소(`v2_places`)와 장소에 딸린 영업시간·태그·시설·상세·임베딩, 지역 태그는
 * [places-admin.controller.ts](./places-admin.controller.ts) 가 맡는다.
 */

const created: ColumnDef = {
  column: 'created_at',
  type: 'datetime',
  description: '만든 시각 (UTC)',
  readOnly: true,
};
const updated: ColumnDef = {
  column: 'updated_at',
  type: 'datetime',
  description: '마지막으로 고친 시각 (UTC)',
  readOnly: true,
};
const autoId = (description = '자동 증가 id'): ColumnDef => ({
  column: 'id',
  type: 'int',
  description,
  readOnly: true,
});

/** `region_id` 가 가리키는 지역 이름. */
const regionName: ColumnDef = lookupName(
  'region_name',
  { from: 'region_id', table: 'v2_regions', match: 'id', pick: 'name' },
  'regionId 가 가리키는 지역 이름. 없거나 비어 있으면 null (목록용 — 보내지 않는다)',
);

/** `category` 코드의 한글 이름. */
const categoryName: ColumnDef = lookupName(
  'category_name',
  { from: 'category', table: 'v2_categories', match: 'code', pick: 'name' },
  '카테고리 이름 (목록용 — 보내지 않는다)',
);

/** 도시 코드(`origin_city`·`dest_city`)의 항공 도시 이름. */
const cityName = (column: string, from: string, what: string): ColumnDef =>
  lookupName(
    column,
    { from, table: 'v2_flight_cities', match: 'code', pick: 'name' },
    `${what} 도시 이름. 등록되지 않은 코드면 null (목록용 — 보내지 않는다)`,
  );

const userId: ColumnDef = {
  column: 'user_id',
  type: 'string',
  description: 'v1 users.id (카카오 사용자 UUID). 모르면 null',
  nullable: true,
  readOnly: true,
  filter: true,
};

export const REGION_LEVELS = ['COUNTRY', 'STATE', 'CITY', 'DISTRICT'] as const;

export const REGIONS: ResourceDef = {
  name: 'V2Region',
  path: 'regions',
  table: 'v2_regions',
  tag: 'v2 관리 · 지역',
  label: '지역',
  description:
    '나라 > 도(주) > 도시 > 구역. 장소는 지역 아래에 들어간다. 별칭(aliases)은 사용자가 ' +
    '부르는 다른 이름이다 (강능, gangneung). 비교할 때는 공백을 빼고 영문 소문자로 맞춘다.',
  pk: 'id',
  columns: [
    autoId(),
    {
      column: 'parent_id',
      type: 'int',
      description: '상위 지역 id. 나라면 null',
      nullable: true,
      filter: true,
      example: 1,
    },
    {
      column: 'level',
      type: 'enum',
      values: REGION_LEVELS,
      description: '단계',
      required: true,
      filter: true,
      example: 'CITY',
    },
    { column: 'name', type: 'string', description: '표준 이름', required: true, maxLength: 50, example: '강릉' },
    {
      column: 'aliases',
      type: 'json',
      json: 'stringArray',
      description: '다른 이름들',
      nullable: true,
      example: ['강능', 'gangneung'],
    },
    {
      column: 'country_code',
      type: 'string',
      description: 'ISO 3166-1 alpha-2',
      required: true,
      maxLength: 2,
      filter: true,
      example: 'KR',
    },
    {
      column: 'timezone',
      type: 'string',
      description: '영업시간 판단 기준 시간대 (IANA)',
      nullable: true,
      maxLength: 40,
      example: 'Asia/Seoul',
    },
    { column: 'currency', type: 'string', description: '통화 (ISO 4217)', nullable: true, maxLength: 3, example: 'KRW' },
    created,
  ],
  search: ['name'],
  sorts: { name: 'name, id', id: 'id', recent: 'created_at DESC, id DESC' },
  ops: 'full',
  maxPageSize: 1000,
};

export const CATEGORIES: ResourceDef = {
  name: 'V2Category',
  path: 'categories',
  table: 'v2_categories',
  tag: 'v2 관리 · 기준 목록',
  label: '카테고리',
  description: '장소 종류. 코드는 대문자로 쓰고 한 번 정하면 바꿀 수 없다 (장소가 코드로 가리킨다).',
  pk: 'code',
  columns: [
    {
      column: 'code',
      type: 'string',
      description: '코드 (대문자)',
      required: true,
      immutable: true,
      maxLength: 30,
      example: 'BAKERY',
    },
    { column: 'name', type: 'string', description: '이름', required: true, maxLength: 30, example: '빵집' },
    { column: 'sort_order', type: 'int', description: '보여줄 순서', min: -32768, max: 32767, example: 7 },
  ],
  sorts: { order: 'sort_order, code', code: 'code' },
  ops: 'full',
};

export const TAG_TYPES: ResourceDef = {
  name: 'V2TagType',
  path: 'tag-types',
  table: 'v2_tag_types',
  tag: 'v2 관리 · 기준 목록',
  label: '태그 종류',
  description: '태그 묶음 (동행, 분위기, 테마 …). 코드는 한 번 정하면 바꿀 수 없다.',
  pk: 'code',
  columns: [
    {
      column: 'code',
      type: 'string',
      description: '코드 (대문자)',
      required: true,
      immutable: true,
      maxLength: 30,
      example: 'MOOD',
    },
    { column: 'name', type: 'string', description: '이름', required: true, maxLength: 30, example: '분위기' },
  ],
  sorts: { code: 'code' },
  ops: 'full',
};

export const TAGS: ResourceDef = {
  name: 'V2Tag',
  path: 'tags',
  table: 'v2_tags',
  tag: 'v2 관리 · 기준 목록',
  label: '태그',
  description:
    '느낌 태그. LLM 은 여기 있는 이름 중에서만 고른다. ⚠️ 종류가 달라도 이름이 겹치면 ' +
    'LLM 결과를 어느 태그로 볼지 알 수 없어서 등록을 막는다 (409).',
  pk: 'id',
  columns: [
    autoId(),
    { column: 'type', type: 'string', description: '태그 종류 코드', required: true, maxLength: 30, filter: true, example: 'MOOD' },
    lookupName(
      'type_name',
      { from: 'type', table: 'v2_tag_types', match: 'code', pick: 'name' },
      '태그 종류 이름 (목록용 — 보내지 않는다)',
    ),
    { column: 'name', type: 'string', description: '이름', required: true, maxLength: 30, example: '로맨틱' },
  ],
  search: ['name'],
  sorts: { type: 'type, name, id', name: 'name, id', id: 'id' },
  ops: 'full',
  unique: ['name'],
};

export const FACILITIES: ResourceDef = {
  name: 'V2Facility',
  path: 'facilities',
  table: 'v2_facilities',
  tag: 'v2 관리 · 기준 목록',
  label: '시설',
  description: '있음/없음으로 나뉘는 시설 (수영장, 조식, 주차 …). 장소마다의 값은 장소 API 에서 고친다.',
  pk: 'id',
  columns: [
    autoId(),
    { column: 'name', type: 'string', description: '이름', required: true, maxLength: 30, example: '수영장' },
  ],
  search: ['name'],
  sorts: { name: 'name, id', id: 'id' },
  ops: 'full',
};

export const PLACE_LINKS: ResourceDef = {
  name: 'V2PlaceLink',
  path: 'place-links',
  table: 'v2_place_links',
  tag: 'v2 관리 · 장소',
  label: '예약 링크',
  description:
    '판매처별 예약(상세) 페이지 주소. **날짜·인원을 붙이지 않은 주소**를 넣는다 — 응답할 때 ' +
    '사용자 조건을 붙이고, 클릭할 때 애드픽 커미션 링크로 바꾼다 (DESIGN.md 13장). 장소마다 판매처 하나에 한 줄.',
  pk: 'id',
  columns: [
    autoId(),
    { column: 'place_id', type: 'int', description: '장소 id', required: true, immutable: true, filter: true, example: 101 },
    {
      column: 'merchant',
      type: 'string',
      description: '판매처 (trip 등). 애드픽을 거쳐도 날짜·인원이 유지되는 판매처만 넣는다',
      required: true,
      maxLength: 32,
      filter: true,
      example: 'trip',
    },
    {
      column: 'url',
      type: 'string',
      description: '상세 페이지 주소 (날짜·인원 없이)',
      required: true,
      maxLength: 1000,
      example: 'https://kr.trip.com/hotels/detail/?hotelId=123456',
    },
    { column: 'is_active', type: 'bool', description: '응답에 쓸지', filter: true, example: true },
    { column: 'checked_at', type: 'datetime', description: '열어서 확인한 시각', nullable: true },
    created,
    updated,
  ],
  sorts: { recent: 'updated_at DESC, id DESC', id: 'id' },
  ops: 'full',
};

export const ROOM_TYPES: ResourceDef = {
  name: 'V2RoomType',
  path: 'room-types',
  table: 'v2_room_types',
  tag: 'v2 관리 · 장소',
  label: '객실',
  description: '숙소의 객실 종류. 숙소 상세(PUT /places/{id}/stay)가 먼저 있어야 한다. 가격은 참고가다.',
  pk: 'id',
  columns: [
    autoId(),
    { column: 'place_id', type: 'int', description: '숙소 장소 id', required: true, immutable: true, filter: true, example: 101 },
    { column: 'name', type: 'string', description: '이름', required: true, maxLength: 100, example: '디럭스 오션뷰' },
    { column: 'max_guests', type: 'int', description: '최대 인원', nullable: true, min: 1, max: 127, example: 2 },
    { column: 'bed_type', type: 'string', description: '침대', nullable: true, maxLength: 30, example: '킹' },
    { column: 'view_type', type: 'string', description: '전망', nullable: true, maxLength: 30, example: '오션뷰' },
    { column: 'base_price', type: 'int', description: '1박 참고가 (원)', nullable: true, min: 0, example: 180000 },
  ],
  sorts: { id: 'id' },
  ops: 'full',
};

export const FLIGHT_CITIES: ResourceDef = {
  name: 'V2FlightCity',
  path: 'flight-cities',
  table: 'v2_flight_cities',
  tag: 'v2 관리 · 항공권',
  label: '항공권 도시',
  description:
    '항공권 출발·도착 도시 (IATA 도시 코드). 공항이 여럿이면 `providerCodes.defaultAirport` 로 ' +
    '대표 공항을 정한다 (서울 → ICN). 없으면 코드순 첫 공항을 쓴다. ' +
    '`countryCode` 가 둘 다 KR 이면 국내선으로 보고 서울 쪽을 김포로 바꾼다.',
  pk: 'code',
  columns: [
    { column: 'code', type: 'string', description: 'IATA 도시 코드', required: true, immutable: true, maxLength: 3, example: 'SEL' },
    { column: 'name', type: 'string', description: '이름', required: true, maxLength: 50, example: '서울' },
    {
      column: 'country_code',
      type: 'string',
      description: '나라 (ISO 3166-1 alpha-2). 국내선 판정에만 쓴다 — 비우면 해외로 친다',
      nullable: true,
      maxLength: 2,
      filter: true,
      example: 'KR',
    },
    { column: 'aliases', type: 'json', json: 'stringArray', description: '다른 이름들', nullable: true, example: ['seoul'] },
    { column: 'region_id', type: 'int', description: '연결된 v2 지역 id', nullable: true, filter: true },
    regionName,
    {
      column: 'provider_codes',
      type: 'json',
      json: 'object',
      description: '판매처별 코드와 대표 공항',
      nullable: true,
      example: { defaultAirport: 'ICN' },
    },
  ],
  search: ['name'],
  sorts: { code: 'code', name: 'name, code' },
  ops: 'full',
  maxPageSize: 1000,
};

export const FLIGHT_AIRPORTS: ResourceDef = {
  name: 'V2FlightAirport',
  path: 'flight-airports',
  table: 'v2_flight_airports',
  tag: 'v2 관리 · 항공권',
  label: '공항',
  description: '공항 (IATA 공항 코드). "인천"처럼 공항을 말하면 그 공항으로 검색한다.',
  pk: 'code',
  columns: [
    { column: 'code', type: 'string', description: 'IATA 공항 코드', required: true, immutable: true, maxLength: 3, example: 'ICN' },
    { column: 'city_code', type: 'string', description: '도시 코드', required: true, maxLength: 3, filter: true, example: 'SEL' },
    { column: 'name', type: 'string', description: '이름', required: true, maxLength: 50, example: '인천' },
    { column: 'aliases', type: 'json', json: 'stringArray', description: '다른 이름들', nullable: true, example: ['인천공항'] },
    { column: 'provider_codes', type: 'json', json: 'object', description: '판매처별 코드', nullable: true },
  ],
  search: ['name'],
  sorts: { code: 'code', name: 'name, code' },
  ops: 'full',
};

export const FLIGHT_BATCH_ROUTES: ResourceDef = {
  name: 'V2FlightBatchRoute',
  path: 'flight-batch-routes',
  table: 'v2_flight_batch_routes',
  tag: 'v2 관리 · 항공권',
  label: '배치 노선',
  description:
    '외부 수집 배치가 가격을 모을 노선 (도시 쌍). 여기 켜 둔 노선이 `GET /api/v2/flight-prices/routes` 로 나가고, ' +
    '배치가 보낸 가격이 `flight-month-prices`(월별)·`flight-prices`(날짜별)에 쌓여 카드의 예상가가 된다. 해외 출발도 넣을 수 있다 — ' +
    '출발·도착 둘 다 `flight-cities` 에 있어야 한다. 도시는 `GET /flight-countries` → `GET /flight-cities?countryCode=` 로 고른다.',
  pk: 'id',
  columns: [
    autoId(),
    { column: 'origin_city', type: 'string', description: '출발 도시 코드', required: true, maxLength: 3, filter: true, example: 'SEL' },
    { column: 'dest_city', type: 'string', description: '도착 도시 코드', required: true, maxLength: 3, filter: true, example: 'OSA' },
    cityName('origin_name', 'origin_city', '출발'),
    cityName('dest_name', 'dest_city', '도착'),
    { column: 'months_ahead', type: 'int', description: '몇 달 앞까지', min: 1, max: 12, example: 3 },
    { column: 'priority', type: 'int', description: '우선순위 (클수록 먼저)', min: -32768, max: 32767, example: 0 },
    { column: 'is_active', type: 'bool', description: '배치에 넣을지', filter: true, example: true },
    { column: 'last_run_at', type: 'datetime', description: '마지막 실행', nullable: true, readOnly: true },
    {
      column: 'last_status',
      type: 'enum',
      values: ['SUCCESS', 'EMPTY', 'FAILED'],
      description: '마지막 결과',
      nullable: true,
      readOnly: true,
    },
  ],
  sorts: { priority: 'priority DESC, id', id: 'id' },
  ops: 'full',
  maxPageSize: 1000,
};

export const FLIGHT_PRICES: ResourceDef = {
  name: 'V2FlightPrice',
  path: 'flight-prices',
  table: 'v2_flight_prices',
  tag: 'v2 관리 · 항공권',
  label: '항공권 날짜별 예상가',
  description:
    '수집 배치가 보낸 **그 일정**(가는 날 ~ 오는 날) 왕복 1인 최저가. 사용자가 날짜를 말했고 일정이 정확히 같을 때 월별보다 먼저 카드에 나간다. ' +
    '도시 쌍 × 가는 날 × 오는 날마다 한 행이고 같은 칸이면 덮어쓴다. 받은 지 7 일이 지나면 쓰지 않는다. 사람이 넣지 않는다 — 잘못된 가격은 지운다.',
  pk: 'id',
  columns: [
    autoId(),
    { column: 'origin_city', type: 'string', description: '출발 도시', readOnly: true, filter: true },
    { column: 'dest_city', type: 'string', description: '도착 도시', readOnly: true, filter: true },
    { column: 'origin_airport', type: 'string', description: '출발 공항 (참고값, 안 보냈으면 비어 있다)', nullable: true, readOnly: true },
    { column: 'dest_airport', type: 'string', description: '도착 공항 (참고값, 안 보냈으면 비어 있다)', nullable: true, readOnly: true },
    { column: 'depart_date', type: 'date', description: '가는 날', readOnly: true, filter: true },
    { column: 'return_date', type: 'date', description: '오는 날. 지금은 왕복만 받는다', nullable: true, readOnly: true },
    { column: 'price_per_adult', type: 'number', description: '성인 1인 가격', readOnly: true },
    { column: 'currency', type: 'string', description: '통화', readOnly: true },
    { column: 'provider', type: 'string', description: '가격 출처', readOnly: true, filter: true },
    { column: 'fetched_date', type: 'date', description: '받은 날 (한국 날짜)', readOnly: true },
    { column: 'fetched_at', type: 'datetime', description: '받은 시각 (UTC)', readOnly: true },
    { column: 'expires_at', type: 'datetime', description: '이 시각까지 쓴다 (받은 시각 + 7 일)', readOnly: true },
  ],
  sorts: { recent: 'fetched_at DESC, id DESC', depart: 'depart_date, id' },
  ops: 'read-delete',
};

export const FLIGHT_MONTH_PRICES: ResourceDef = {
  name: 'V2FlightMonthPrice',
  path: 'flight-month-prices',
  table: 'v2_flight_month_prices',
  tag: 'v2 관리 · 항공권',
  label: '항공권 월별 예상가',
  description:
    '수집 배치가 모은 **그 달** 왕복 1인 최저가(박수 무관). 평소 카드에 나가는 값이다. 노선 × 달마다 한 행이고 같은 칸이면 덮어쓴다. 사람이 넣지 않는다 — 잘못된 가격은 지운다.',
  pk: 'id',
  columns: [
    autoId(),
    { column: 'origin_city', type: 'string', description: '출발 도시', readOnly: true, filter: true },
    { column: 'dest_city', type: 'string', description: '도착 도시', readOnly: true, filter: true },
    cityName('origin_name', 'origin_city', '출발'),
    cityName('dest_name', 'dest_city', '도착'),
    { column: 'depart_month', type: 'string', description: '출발 달 (YYYY-MM)', readOnly: true, filter: true },
    { column: 'nights', type: 'int', description: '그 최저가가 몇 박 일정이었는지 (참고값, 키 아님). 안 보냈으면 비어 있다', nullable: true, readOnly: true },
    { column: 'price_per_adult', type: 'number', description: '성인 1인 가격', readOnly: true },
    { column: 'currency', type: 'string', description: '통화', readOnly: true },
    { column: 'provider', type: 'string', description: '가격 출처', readOnly: true, filter: true },
    { column: 'fetched_at', type: 'datetime', description: '받은 시각 (UTC)', readOnly: true },
  ],
  sorts: { cheap: 'depart_month, price_per_adult, id', recent: 'fetched_at DESC, id DESC' },
  ops: 'read-delete',
};

export const FLIGHT_SEARCHES: ResourceDef = {
  name: 'V2FlightSearch',
  path: 'flight-searches',
  table: 'v2_flight_searches',
  tag: 'v2 관리 · 기록',
  label: '항공권 검색 기록',
  description: '사용자가 물은 항공권 조건과 보여준 가격.',
  pk: 'id',
  columns: [
    autoId(),
    userId,
    { column: 'user_query', type: 'string', description: '사용자 발화', nullable: true, readOnly: true },
    { column: 'origin_city', type: 'string', description: '출발 도시', readOnly: true, filter: true },
    { column: 'dest_city', type: 'string', description: '도착 도시', readOnly: true, filter: true },
    { column: 'origin_airport', type: 'string', description: '말한 출발 공항', nullable: true, readOnly: true },
    { column: 'dest_airport', type: 'string', description: '말한 도착 공항', nullable: true, readOnly: true },
    { column: 'depart_date', type: 'date', description: '가는 날. 날짜를 안 말했으면 null', nullable: true, readOnly: true },
    { column: 'return_date', type: 'date', description: '오는 날', nullable: true, readOnly: true },
    { column: 'adults', type: 'int', description: '성인', readOnly: true },
    { column: 'children', type: 'int', description: '어린이', readOnly: true },
    { column: 'infants', type: 'int', description: '유아', readOnly: true },
    { column: 'price_id', type: 'int', description: '보여준 날짜별 가격 행. 날짜별을 보여줬을 때만', nullable: true, readOnly: true },
    { column: 'month_price_id', type: 'int', description: '보여준 월별 가격 행. 날짜별이 없어 월별로 넘어갔을 때만', nullable: true, readOnly: true },
    { column: 'shown_price', type: 'number', description: '보여준 1인 가격', nullable: true, readOnly: true },
    { column: 'shown_currency', type: 'string', description: '통화', nullable: true, readOnly: true },
    created,
  ],
  sorts: { recent: 'created_at DESC, id DESC' },
  ops: 'read',
};

export const OUTBOUND_LINKS: ResourceDef = {
  name: 'V2OutboundLink',
  path: 'outbound-links',
  table: 'v2_outbound_links',
  tag: 'v2 관리 · 기록',
  label: '링크 기록',
  description: '응답에 넣은 링크 한 줄 = 1행. 노출과 클릭이 같은 행이다 (clickCount > 0 이면 눌렸다).',
  pk: 'id',
  columns: [
    autoId(),
    { column: 'click_id', type: 'string', description: '/v2/r/{clickId} 의 키', readOnly: true },
    userId,
    { column: 'message_id', type: 'int', description: '링크를 낸 봇 메시지', nullable: true, readOnly: true, filter: true },
    {
      column: 'kind',
      type: 'enum',
      values: ['BOOKING', 'FLIGHT', 'MAP', 'OFFICIAL'],
      description: '링크 종류',
      readOnly: true,
      filter: true,
    },
    { column: 'place_id', type: 'int', description: '장소', nullable: true, readOnly: true, filter: true },
    { column: 'flight_search_id', type: 'int', description: '항공권 검색', nullable: true, readOnly: true, filter: true },
    { column: 'merchant', type: 'string', description: '판매처', nullable: true, readOnly: true, filter: true },
    { column: 'position', type: 'int', description: '카드에서 몇 번째 (0부터)', readOnly: true },
    { column: 'source_url', type: 'string', description: '원본 주소 (조건 포함)', readOnly: true },
    { column: 'identity_url', type: 'string', description: '조건을 뗀 주소 (애드픽 추적 코드용)', nullable: true, readOnly: true },
    { column: 'target_url', type: 'string', description: '마지막 클릭 때 보낸 주소', nullable: true, readOnly: true },
    { column: 'affiliate_link_id', type: 'int', description: '쓴 커미션 링크', nullable: true, readOnly: true },
    { column: 'click_count', type: 'int', description: '클릭 수', readOnly: true },
    { column: 'first_clicked_at', type: 'datetime', description: '처음 클릭', nullable: true, readOnly: true },
    { column: 'last_clicked_at', type: 'datetime', description: '마지막 클릭', nullable: true, readOnly: true },
    created,
  ],
  sorts: { recent: 'created_at DESC, id DESC', clicks: 'click_count DESC, id DESC' },
  ops: 'read',
};

export const AFFILIATE_LINKS: ResourceDef = {
  name: 'V2AffiliateLink',
  path: 'affiliate-links',
  table: 'v2_affiliate_links',
  tag: 'v2 관리 · 기록',
  label: '커미션 링크 캐시',
  description:
    '애드픽이 바꿔 준 커미션 링크 캐시. 지우면 다음 클릭 때 다시 변환한다 (분당 60회 한도를 쓴다).',
  pk: 'id',
  columns: [
    autoId(),
    { column: 'partner', type: 'string', description: '변환한 곳 (adpick)', readOnly: true },
    { column: 'merchant', type: 'string', description: '판매처', nullable: true, readOnly: true, filter: true },
    { column: 'source_url', type: 'string', description: '원본 주소', readOnly: true },
    { column: 'affiliate_url', type: 'string', description: '커미션 링크', nullable: true, readOnly: true },
    { column: 'p_data', type: 'string', description: '애드픽 추적 코드', nullable: true, readOnly: true },
    { column: 'merchant_name', type: 'string', description: '판매처 이름 (애드픽)', nullable: true, readOnly: true },
    { column: 'commission_per', type: 'number', description: '수수료율', nullable: true, readOnly: true },
    { column: 'status', type: 'string', description: 'ok · failed · fallback · pending', readOnly: true, filter: true },
    { column: 'error', type: 'string', description: '실패 사유', nullable: true, readOnly: true },
    { column: 'converted_at', type: 'datetime', description: '변환 시각', nullable: true, readOnly: true },
    { column: 'expires_at', type: 'datetime', description: '이 시각까지 다시 쓴다', nullable: true, readOnly: true },
    created,
    updated,
  ],
  sorts: { recent: 'updated_at DESC, id DESC' },
  ops: 'read-delete',
};

export const FILL_LOGS: ResourceDef = {
  name: 'V2PlaceFillLog',
  path: 'place-fill-logs',
  table: 'v2_place_fill_logs',
  tag: 'v2 관리 · 기록',
  label: '장소 채우기 기록',
  description:
    '어느 지역·종류를 언제 채웠고 몇 개를 받아 몇 개를 넣었나 (DESIGN.md 11장). ' +
    '같은 조건이 동시에 두 번 돌지 않게 하는 잠금이기도 하다. ' +
    'DONE 이 있는 지역은 일괄 채우기(places/fill/next)가 건너뛴다 — 다시 채우려면 그 줄을 지운다.',
  pk: null,
  columns: [
    { column: 'region_id', type: 'int', description: '지역', readOnly: true, filter: true },
    regionName,
    { column: 'category', type: 'string', description: '카테고리', readOnly: true, filter: true },
    categoryName,
    { column: 'condition_key', type: 'string', description: '필수 시설 (이름순)', readOnly: true },
    { column: 'status', type: 'enum', values: ['RUNNING', 'DONE', 'FAILED'], description: '상태', readOnly: true, filter: true },
    { column: 'found_count', type: 'int', description: '찾은 수', readOnly: true },
    { column: 'saved_count', type: 'int', description: '저장한 수', readOnly: true },
    { column: 'searched_at', type: 'datetime', description: '검색 시각', readOnly: true },
  ],
  sorts: { recent: 'searched_at DESC, region_id, category, condition_key' },
  ops: 'read',
};

export const CHAT_SESSIONS: ResourceDef = {
  name: 'V2ChatSession',
  path: 'chat-sessions',
  table: 'v2_chat_sessions',
  tag: 'v2 관리 · 기록',
  label: '대화',
  description:
    `카카오 대화 묶음. 같은 사람의 마지막 메시지에서 V2_SESSION_IDLE_MINUTES 가 지나면 새 대화다. ` +
    '메시지는 /chat-messages?sessionId= 로 본다. 지우면 메시지도 같이 지워진다.',
  pk: 'id',
  columns: [
    autoId(),
    userId,
    created,
    { column: 'last_active_at', type: 'datetime', description: '마지막 메시지 시각', readOnly: true },
  ],
  sorts: { recent: 'last_active_at DESC, id DESC', created: 'created_at DESC, id DESC' },
  ops: 'read-delete',
};

export const CHAT_MESSAGES: ResourceDef = {
  name: 'V2ChatMessage',
  path: 'chat-messages',
  table: 'v2_chat_messages',
  tag: 'v2 관리 · 기록',
  label: '대화 메시지',
  description: '사용자 발화(USER)와 봇 응답(ASSISTANT). 분석 결과는 USER 에, 추천한 장소는 ASSISTANT 에 있다.',
  pk: 'id',
  columns: [
    autoId(),
    { column: 'session_id', type: 'int', description: '대화', readOnly: true, filter: true },
    { column: 'role', type: 'enum', values: ['USER', 'ASSISTANT'], description: '누가', readOnly: true, filter: true },
    { column: 'content', type: 'string', description: '내용', readOnly: true },
    { column: 'rewritten_query', type: 'string', description: '재작성한 질의', nullable: true, readOnly: true },
    { column: 'parsed_query', type: 'json', json: 'object', description: '분석 결과', nullable: true, readOnly: true },
    { column: 'place_ids', type: 'json', json: 'numberArray', description: '추천한 장소 id', nullable: true, readOnly: true },
    created,
  ],
  search: ['content'],
  sorts: { order: 'session_id, id', recent: 'id DESC' },
  ops: 'read',
};

export const COURSES: ResourceDef = {
  name: 'V2Course',
  path: 'courses',
  table: 'v2_courses',
  tag: 'v2 관리 · 기록',
  label: '코스',
  description: '저장된 코스. 코스 구성은 아직 없다 (DESIGN.md 14장 4단계). 방문 순서는 /course-items?courseId= 로 본다.',
  pk: 'id',
  columns: [
    autoId(),
    userId,
    { column: 'region_id', type: 'int', description: '지역', readOnly: true, filter: true },
    regionName,
    { column: 'title', type: 'string', description: '제목', readOnly: true },
    { column: 'user_query', type: 'string', description: '사용자 발화', nullable: true, readOnly: true },
    { column: 'parsed_query', type: 'json', json: 'object', description: '분석 결과', nullable: true, readOnly: true },
    { column: 'days', type: 'int', description: '일수', readOnly: true },
    created,
  ],
  sorts: { recent: 'created_at DESC, id DESC' },
  ops: 'read-delete',
};

export const COURSE_ITEMS: ResourceDef = {
  name: 'V2CourseItem',
  path: 'course-items',
  table: 'v2_course_items',
  tag: 'v2 관리 · 기록',
  label: '코스 방문 순서',
  description: '코스의 장소와 순서.',
  pk: 'id',
  columns: [
    autoId(),
    { column: 'course_id', type: 'int', description: '코스', readOnly: true, filter: true },
    { column: 'place_id', type: 'int', description: '장소', readOnly: true, filter: true },
    { column: 'day_no', type: 'int', description: '며칠째', readOnly: true },
    { column: 'seq', type: 'int', description: '그날 순서', readOnly: true },
    { column: 'start_time', type: 'time', description: '시작 시각', nullable: true, readOnly: true },
    { column: 'reason', type: 'string', description: '추천 이유', nullable: true, readOnly: true },
  ],
  sorts: { order: 'course_id, day_no, seq' },
  ops: 'read',
};

/** 표 정의로 만드는 관리 API 전부. 순서가 스웨거 순서다. */
export const RESOURCES: ResourceDef[] = [
  REGIONS,
  CATEGORIES,
  TAG_TYPES,
  TAGS,
  FACILITIES,
  PLACE_LINKS,
  ROOM_TYPES,
  FLIGHT_CITIES,
  FLIGHT_AIRPORTS,
  FLIGHT_BATCH_ROUTES,
  FLIGHT_PRICES,
  FLIGHT_MONTH_PRICES,
  FLIGHT_SEARCHES,
  OUTBOUND_LINKS,
  AFFILIATE_LINKS,
  FILL_LOGS,
  CHAT_SESSIONS,
  CHAT_MESSAGES,
  COURSES,
  COURSE_ITEMS,
];

// ------------------------------------------------------------------ 장소 칸
export const VERIFY_STATUSES = ['VERIFIED', 'AUTO', 'REJECTED'] as const;

/** `v2_places` 의 칸. 장소 컨트롤러가 검사와 응답 모양에 쓴다. */
export const PLACE_COLUMNS: ColumnDef[] = [
  autoId('장소 id'),
  { column: 'region_id', type: 'int', description: '지역 id', required: true, filter: true, example: 3 },
  lookupName('region_name', { from: 'region_id', table: 'v2_regions', match: 'id', pick: 'name' }, '지역 이름'),
  { column: 'category', type: 'string', description: '카테고리 코드', required: true, maxLength: 30, filter: true, example: 'STAY' },
  categoryName,
  { column: 'name', type: 'string', description: '이름', required: true, maxLength: 100, example: '파도호텔' },
  { column: 'name_local', type: 'string', description: '현지어 이름', nullable: true, maxLength: 200 },
  { column: 'name_en', type: 'string', description: '영문 이름. 위키미디어 사진 찾기에 쓴다', nullable: true, maxLength: 200, example: 'Ojukheon' },
  {
    column: 'description',
    type: 'string',
    description: '설명. 임베딩 문장에 들어간다',
    nullable: true,
    maxLength: 5000,
    example: '강릉 바다 앞 4성급 호텔. 오션뷰 객실과 수영장이 있다',
  },
  { column: 'address', type: 'string', description: '주소', nullable: true, maxLength: 255 },
  {
    column: 'image_url',
    type: 'string',
    description: '카드 썸네일. https 만. 비우면 사진 없이 나간다',
    nullable: true,
    maxLength: 1000,
    https: true,
    example: 'https://img.example.com/padohotel.jpg',
  },
  {
    column: 'image_source',
    type: 'string',
    description: '사진을 찾은 문서 주소 (저작자 표시용). imageUrl 만 바꾸면 비워진다',
    nullable: true,
    maxLength: 1000,
    https: true,
  },
  { column: 'lat', type: 'number', description: '위도', required: true, min: -90, max: 90, example: 37.7951 },
  { column: 'lng', type: 'number', description: '경도', required: true, min: -180, max: 180, example: 128.9183 },
  {
    column: 'price_level',
    type: 'int',
    description: '1(저렴)~4(고가). 그 지역 물가 기준',
    nullable: true,
    min: 1,
    max: 4,
    example: 3,
  },
  { column: 'stay_minutes', type: 'int', description: '머무는 시간(분)', nullable: true, min: 0, max: 1440, example: 60 },
  { column: 'indoor', type: 'bool', description: '실내인가 (비 오는 날)', nullable: true },
  { column: 'popularity', type: 'number', description: '인기도 0~1', min: 0, max: 1, example: 0.5 },
  {
    column: 'details',
    type: 'json',
    json: 'object',
    description: '화면 표시용 (대표메뉴, area, breakTime 등)',
    nullable: true,
    example: { area: '죽헌동' },
  },
  { column: 'source', type: 'string', description: '데이터 출처 (manual, tourapi …)', nullable: true, maxLength: 30 },
  { column: 'source_id', type: 'string', description: '출처의 고유 id. 출처와 합쳐 유일하다', nullable: true, maxLength: 50 },
  { column: 'is_active', type: 'bool', description: '추천에 쓸지. 폐업하면 false (지우지 않는다)', filter: true },
  {
    column: 'verify_status',
    type: 'enum',
    values: VERIFY_STATUSES,
    description: 'VERIFIED 사람이 확인 · AUTO 자동 등록 (점수 ×0.9, "방문 전 확인") · REJECTED 추천 제외',
    filter: true,
    example: 'VERIFIED',
  },
  { column: 'verified_at', type: 'datetime', description: 'VERIFIED 로 바꾼 시각', nullable: true, readOnly: true },
  created,
  updated,
];

/** 장소. 경로는 직접 짠 컨트롤러가 연다 — 상세·삭제 규칙이 다르다. 목록·검사만 이 정의를 쓴다. */
export const PLACES: ResourceDef = {
  name: 'V2Place',
  path: 'places',
  table: 'v2_places',
  tag: 'v2 관리 · 장소',
  label: '장소',
  description:
    '추천 대상 장소. 영업시간·태그·시설·상세·임베딩은 `/places/{id}/…` 로 따로 고친다. ' +
    '폐업은 지우지 말고 isActive=false 로 둔다 (클릭 기록이 가리킨다).',
  pk: 'id',
  columns: PLACE_COLUMNS,
  search: ['name'],
  sorts: {
    recent: 'id DESC',
    name: 'name, id',
    popularity: 'popularity DESC, id',
    updated: 'updated_at DESC, id DESC',
  },
  ops: 'full',
};

export const STAY_TYPES = ['HOTEL', 'RESORT', 'PENSION', 'GUESTHOUSE', 'HANOK'] as const;
export const ATTRACTION_TYPES = ['NATURE', 'HISTORY', 'MUSEUM', 'THEMEPARK', 'VIEWPOINT', 'ETC'] as const;

/** 숙소 상세 (`v2_stay_details`). 장소 카테고리가 STAY 일 때만. */
export const STAY_COLUMNS: ColumnDef[] = [
  { column: 'stay_type', type: 'enum', values: STAY_TYPES, description: '숙소 종류', required: true, example: 'HOTEL' },
  { column: 'star_rating', type: 'int', description: '성급 1~5', nullable: true, min: 1, max: 5, example: 4 },
  { column: 'checkin_time', type: 'time', description: '체크인 시각', nullable: true, example: '15:00' },
  { column: 'checkout_time', type: 'time', description: '체크아웃 시각', nullable: true, example: '11:00' },
  { column: 'min_price', type: 'int', description: '최저가(원). 표시용 참고값', nullable: true, min: 0, example: 120000 },
];

/** 관광지 상세 (`v2_attraction_details`). 카테고리가 ATTRACTION·BEACH 일 때만. */
export const ATTRACTION_COLUMNS: ColumnDef[] = [
  {
    column: 'attraction_type',
    type: 'enum',
    values: ATTRACTION_TYPES,
    description: '관광지 종류',
    required: true,
    example: 'NATURE',
  },
  { column: 'admission_fee', type: 'int', description: '입장료(원). 무료면 0', nullable: true, min: 0, example: 0 },
  { column: 'need_booking', type: 'bool', description: '예약이 필요한가', nullable: true },
  { column: 'best_time', type: 'string', description: '가기 좋은 때 (일출, 오후 …)', nullable: true, maxLength: 30 },
  { column: 'official_url', type: 'string', description: '공식 홈페이지', nullable: true, maxLength: 500 },
];

/** 관리 화면 발화 테스트의 묶음. 카카오 대화(chat-sessions)와 따로다. 지우면 그 안의 실행도 지워진다. */
export const TEST_SESSIONS: ResourceDef = {
  name: 'V2TestSession',
  path: 'test-sessions',
  table: 'v2_test_sessions',
  tag: 'v2 관리 · 발화 테스트',
  label: '발화 테스트 세션',
  description:
    '발화 테스트 묶음. 같은 세션의 앞 발화가 다음 발화의 "이전 대화" 가 된다 ("거기 근처 맛집" 시험). ' +
    '발화는 `POST /test-runs` 로 넣는다 — sessionId 를 비우면 새 세션이 생긴다.',
  pk: 'id',
  columns: [
    autoId('세션 id'),
    { column: 'title', type: 'string', description: '이름 (비우면 첫 발화)', nullable: true, maxLength: 100, example: '강릉 카페 시나리오' },
    { column: 'created_by', type: 'string', description: '만든 관리자 (계정 이메일 또는 X-Debug-Token)', nullable: true, readOnly: true, filter: true },
    created,
    { column: 'last_active_at', type: 'datetime', description: '마지막 발화 시각', readOnly: true },
  ],
  search: ['title'],
  sorts: { recent: 'last_active_at DESC, id DESC', created: 'created_at DESC, id DESC' },
  ops: 'full',
};

/** 발화 테스트 한 번의 기록. 만들기는 `POST /test-runs` (직접 짠 컨트롤러). */
export const TEST_RUN_COLUMNS: ColumnDef[] = [
  autoId('실행 id'),
  { column: 'session_id', type: 'int', description: '세션 id', readOnly: true, filter: true },
  { column: 'utterance', type: 'string', description: '넣은 발화', readOnly: true },
  { column: 'intent', type: 'string', description: '분석한 의도. 분석 실패면 null', nullable: true, readOnly: true, filter: true },
  { column: 'parsed_query', type: 'json', json: 'object', description: '분석 결과 전체 (지역·카테고리·태그·시설·날짜·되물을 것)', nullable: true, readOnly: true },
  { column: 'reply_text', type: 'string', description: '봇이 한 말 (다음 발화의 이전 대화)', readOnly: true },
  { column: 'place_ids', type: 'json', json: 'numberArray', description: '추천한 장소 id (카드 순서)', nullable: true, readOnly: true },
  {
    column: 'trace',
    type: 'json',
    json: 'object',
    description:
      '추천 과정. stage(어디서 끝났나) · region · center · search(후보 수, 시설로 뺀 곳, 원한 태그, ' +
      '후보별 점수 내역 ranked) · flight · links(카드에 건 주소)',
    nullable: true,
    readOnly: true,
  },
  { column: 'response', type: 'json', json: 'object', description: '카카오 사용자가 받는 응답 JSON 그대로 (링크만 /v2/r 대신 원래 주소)', readOnly: true },
  { column: 'analyze_ms', type: 'int', description: '분석(LLM) 시간', nullable: true, readOnly: true },
  { column: 'search_ms', type: 'int', description: '검색·카드 시간', nullable: true, readOnly: true },
  { column: 'total_ms', type: 'int', description: '전체 시간', readOnly: true },
  { column: 'error', type: 'string', description: '분석 실패 이유', nullable: true, readOnly: true },
  { column: 'created_by', type: 'string', description: '실행한 관리자', nullable: true, readOnly: true, filter: true },
  created,
];

export const TEST_RUNS: ResourceDef = {
  name: 'V2TestRun',
  path: 'test-runs',
  table: 'v2_test_runs',
  tag: 'v2 관리 · 발화 테스트',
  label: '발화 테스트 실행',
  description: '발화 테스트 기록. `?sessionId=` 로 한 세션만, `sort=order` 로 발화 순서대로 본다.',
  pk: 'id',
  columns: TEST_RUN_COLUMNS,
  search: ['utterance'],
  sorts: { recent: 'id DESC', order: 'session_id, id' },
  ops: 'read',
};
