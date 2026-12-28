import type { V2ResourceConfig } from '../types'

const FILL_STATUS_LABELS: Record<string, string> = {
  RUNNING: '도는 중',
  DONE: '끝남',
  FAILED: '실패',
}

const LINK_KIND_LABELS: Record<string, string> = {
  BOOKING: '예약',
  FLIGHT: '항공권',
  MAP: '지도',
  OFFICIAL: '공식',
}

/** 링크·검색·AI 보충 기록. 봇이 남기고 사람은 보기만 한다 (설계서 13장). */

export const OUTBOUND_LINKS: V2ResourceConfig = {
  key: 'outbound-links',
  label: '링크 기록',
  group: '기록',
  ops: 'read',
  description:
    '카드에 넣은 바깥 링크와 클릭 수. 카드에는 원본 대신 /v2/r/{clickId} 가 들어가고, 누를 때 커미션 링크로 바뀐다.',
  path: '/api/v2/admin/outbound-links',
  itemPath: null,
  idKey: 'id',
  titleKey: 'clickId',
  columns: [
    { key: 'id', label: 'id', align: 'right' },
    {
      key: 'kind',
      label: '종류',
      labels: LINK_KIND_LABELS,
      class: 'whitespace-nowrap',
    },
    { key: 'merchant', label: '판매처', format: 'code' },
    { key: 'placeId', label: '장소', align: 'right' },
    { key: 'position', label: '줄', align: 'right' },
    { key: 'clickCount', label: '클릭', align: 'right' },
    { key: 'sourceUrl', label: '원본 주소', class: 'max-w-[20rem] truncate' },
    { key: 'lastClickedAt', label: '마지막 클릭', format: 'datetime', class: 'whitespace-nowrap' },
    { key: 'createdAt', label: '만든 때', format: 'datetime', class: 'whitespace-nowrap' },
  ],
  fields: [],
  filters: [
    {
      key: 'kind',
      label: '종류',
      type: 'enum',
      options: ['BOOKING', 'FLIGHT', 'MAP', 'OFFICIAL'],
      optionLabels: LINK_KIND_LABELS,
    },
    { key: 'merchant', label: '판매처', type: 'text' },
    { key: 'placeId', label: '장소 id', type: 'number' },
    { key: 'userId', label: '사용자 id', type: 'text' },
  ],
  sorts: [
    { value: 'recent', label: '최근순' },
    { value: 'clicks', label: '클릭 많은 순' },
  ],
  searchable: false,
}

export const AFFILIATE_LINKS: V2ResourceConfig = {
  key: 'affiliate-links',
  label: '커미션 링크 캐시',
  group: '기록',
  ops: 'read-delete',
  description:
    '애드픽으로 바꾼 주소를 모아 둔 곳. 잘못 변환된 줄을 지우면 다음 클릭 때 다시 바꾼다.',
  path: '/api/v2/admin/affiliate-links',
  itemPath: '/api/v2/admin/affiliate-links/{id}',
  idKey: 'id',
  titleKey: 'merchant',
  columns: [
    { key: 'id', label: 'id', align: 'right' },
    { key: 'partner', label: '바꾼 곳', format: 'code' },
    { key: 'merchant', label: '판매처', format: 'code' },
    { key: 'status', label: '결과', format: 'code', class: 'whitespace-nowrap' },
    { key: 'commissionPer', label: '수수료율', align: 'right' },
    { key: 'sourceUrl', label: '원본 주소', class: 'max-w-[18rem] truncate' },
    { key: 'error', label: '실패 사유', class: 'max-w-[14rem] truncate' },
    { key: 'expiresAt', label: '언제까지', format: 'datetime', class: 'whitespace-nowrap' },
  ],
  fields: [],
  filters: [
    { key: 'merchant', label: '판매처', type: 'text' },
    { key: 'status', label: '결과', type: 'text', hint: 'ok · failed · fallback · pending' },
  ],
  sorts: [{ value: 'recent', label: '최근순' }],
  searchable: false,
}

export const FLIGHT_SEARCHES: V2ResourceConfig = {
  key: 'flight-searches',
  label: '항공권 검색 기록',
  group: '기록',
  ops: 'read',
  description: '사용자가 항공권을 물어본 기록과 그때 보여 준 1인 가격.',
  path: '/api/v2/admin/flight-searches',
  itemPath: null,
  idKey: 'id',
  titleKey: 'destCity',
  columns: [
    { key: 'id', label: 'id', align: 'right' },
    { key: 'originCity', label: '출발', format: 'code' },
    { key: 'destCity', label: '도착', format: 'code' },
    { key: 'departDate', label: '가는 날', class: 'whitespace-nowrap' },
    { key: 'returnDate', label: '오는 날', class: 'whitespace-nowrap' },
    { key: 'adults', label: '성인', align: 'right' },
    { key: 'shownPrice', label: '보여준 가격', align: 'right' },
    { key: 'monthPriceId', label: '달 가격 id', align: 'right' },
    { key: 'userQuery', label: '발화', class: 'max-w-[20rem] truncate' },
    { key: 'createdAt', label: '물어본 때', format: 'datetime', class: 'whitespace-nowrap' },
  ],
  fields: [],
  filters: [
    { key: 'originCity', label: '출발', type: 'text' },
    { key: 'destCity', label: '도착', type: 'text' },
    { key: 'userId', label: '사용자 id', type: 'text' },
  ],
  sorts: [{ value: 'recent', label: '최근순' }],
  searchable: false,
}

export const PLACE_FILL_LOGS: V2ResourceConfig = {
  key: 'place-fill-logs',
  label: 'AI 보충 기록',
  group: '기록',
  ops: 'read',
  description: '장소가 모자라 AI 검색으로 채운 기록. 같은 조건을 또 돌리지 않게 남긴다.',
  path: '/api/v2/admin/place-fill-logs',
  // 한 줄을 가리키는 경로가 없다 — 키가 지역·종류·조건 셋이라서다.
  itemPath: null,
  idKey: null,
  titleKey: 'category',
  columns: [
    {
      key: 'regionId',
      label: '지역',
      nameKey: 'regionName',
    },
    { key: 'category', label: '종류', nameKey: 'categoryName' },
    { key: 'conditionKey', label: '조건' },
    {
      key: 'status',
      label: '상태',
      labels: FILL_STATUS_LABELS,
      class: 'whitespace-nowrap',
    },
    { key: 'foundCount', label: '찾은 수', align: 'right' },
    { key: 'savedCount', label: '저장한 수', align: 'right' },
    { key: 'searchedAt', label: '검색', format: 'datetime', class: 'whitespace-nowrap' },
  ],
  fields: [],
  filters: [
    {
      key: 'regionId',
      label: '지역',
      type: 'number',
      optionsFrom: { resource: 'regions', value: 'id', label: 'name' },
    },
    {
      key: 'category',
      label: '종류',
      type: 'text',
      optionsFrom: { resource: 'categories', value: 'code', label: 'name' },
    },
    {
      key: 'status',
      label: '상태',
      type: 'enum',
      options: ['RUNNING', 'DONE', 'FAILED'],
      optionLabels: FILL_STATUS_LABELS,
    },
  ],
  sorts: [{ value: 'recent', label: '최근순' }],
  searchable: false,
}
