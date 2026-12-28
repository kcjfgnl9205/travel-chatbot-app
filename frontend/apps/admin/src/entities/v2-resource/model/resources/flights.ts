import { CITY_OPTIONS, ROUTE_COLUMNS, ROUTE_FILTERS } from './flightCommon'

import type { ResourceOptionsSource, V2ResourceConfig } from '../types'

/** 항공권은 예상 최저가와 검색 링크만 준다 (설계서 12장). 도시·공항은 사람이 채운다. */

const REGION_OPTIONS: ResourceOptionsSource = { resource: 'regions', value: 'id', label: 'name' }

export const FLIGHT_CITIES: V2ResourceConfig = {
  key: 'flight-cities',
  label: '도시',
  group: '항공권',
  ops: 'full',
  description:
    '도시만 말했을 때 어느 공항으로 검색할지 정하는 표. 판매처별 코드와 대표 공항은 providerCodes 에 둔다.',
  path: '/api/v2/admin/flight-cities',
  itemPath: '/api/v2/admin/flight-cities/{id}',
  idKey: 'code',
  titleKey: 'name',
  columns: [
    { key: 'code', label: '코드', format: 'code' },
    { key: 'name', label: '이름' },
    { key: 'countryCode', label: '나라', format: 'country' },
    { key: 'aliases', label: '다른 이름', format: 'list' },
    { key: 'regionId', label: '지역', nameKey: 'regionName' },
    { key: 'providerCodes', label: '판매처 코드', format: 'json', class: 'max-w-[18rem] truncate' },
  ],
  fields: [
    { key: 'code', label: 'IATA 도시 코드', type: 'text', required: true, immutable: true },
    { key: 'name', label: '이름', type: 'text', required: true },
    {
      key: 'countryCode',
      label: '나라 코드',
      type: 'text',
      hint: 'ISO 3166-1 두 글자 (KR). 비우면 해외로 쳐서 서울 쪽이 김포로 안 바뀐다',
    },
    { key: 'aliases', label: '다른 이름', type: 'tags', hint: '쉼표로 나눠 적는다' },
    {
      key: 'regionId',
      label: '연결할 지역',
      type: 'number',
      optionsFrom: REGION_OPTIONS,
      clearable: true,
    },
    {
      key: 'providerCodes',
      label: '판매처 코드',
      type: 'json',
      hint: '예: {"defaultAirport":"ICN"}',
    },
  ],
  // 검색창 하나로 찾는다 — 서버가 코드·이름·다른 이름을 함께 찾게 바뀌면 그대로 따라간다
  filters: [],
  sorts: [
    { value: 'code', label: '코드순' },
    { value: 'name', label: '이름순' },
  ],
  searchable: true,
  maxPageSize: 1000,
}

export const FLIGHT_AIRPORTS: V2ResourceConfig = {
  key: 'flight-airports',
  label: '공항',
  group: '항공권',
  ops: 'full',
  description: '사용자가 공항을 콕 집어 말했을 때 알아듣는 표.',
  path: '/api/v2/admin/flight-airports',
  itemPath: '/api/v2/admin/flight-airports/{id}',
  idKey: 'code',
  titleKey: 'name',
  columns: [
    { key: 'code', label: '코드', format: 'code' },
    { key: 'cityCode', label: '도시', format: 'code' },
    { key: 'name', label: '이름' },
    { key: 'aliases', label: '다른 이름', format: 'list' },
    { key: 'providerCodes', label: '판매처 코드', format: 'json', class: 'max-w-[18rem] truncate' },
  ],
  fields: [
    { key: 'code', label: 'IATA 공항 코드', type: 'text', required: true, immutable: true },
    { key: 'cityCode', label: '도시', type: 'text', required: true, optionsFrom: CITY_OPTIONS },
    { key: 'name', label: '이름', type: 'text', required: true },
    { key: 'aliases', label: '다른 이름', type: 'tags', hint: '쉼표로 나눠 적는다' },
    { key: 'providerCodes', label: '판매처 코드', type: 'json' },
  ],
  filters: [],
  sorts: [
    { value: 'code', label: '코드순' },
    { value: 'name', label: '이름순' },
  ],
  searchable: true,
}

export const FLIGHT_BATCH_ROUTES: V2ResourceConfig = {
  key: 'flight-batch-routes',
  label: '배치 노선',
  group: '항공권',
  ops: 'full',
  description: '하루 한 번 예상가를 미리 받아 두는 인기 노선. 우선순위가 클수록 먼저 돈다.',
  path: '/api/v2/admin/flight-batch-routes',
  itemPath: '/api/v2/admin/flight-batch-routes/{id}',
  idKey: 'id',
  titleKey: 'destCity',
  columns: [
    { key: 'id', label: 'id', align: 'right' },
    ...ROUTE_COLUMNS,
    { key: 'monthsAhead', label: '몇 달 앞', align: 'right' },
    { key: 'priority', label: '우선순위', align: 'right' },
    { key: 'isActive', label: '수집 중', format: 'bool', class: 'whitespace-nowrap' },
    { key: 'lastRunAt', label: '마지막 실행', format: 'datetime', class: 'whitespace-nowrap' },
    { key: 'lastStatus', label: '결과', class: 'whitespace-nowrap' },
  ],
  fields: [
    {
      key: 'originCity',
      label: '출발 도시',
      type: 'text',
      required: true,
      optionsFrom: CITY_OPTIONS,
    },
    {
      key: 'destCity',
      label: '도착 도시',
      type: 'text',
      required: true,
      optionsFrom: CITY_OPTIONS,
    },
    { key: 'monthsAhead', label: '몇 달 앞까지', type: 'number' },
    { key: 'priority', label: '우선순위', type: 'number', hint: '클수록 먼저' },
    { key: 'isActive', label: '배치에 넣나', type: 'boolean' },
  ],
  filters: [...ROUTE_FILTERS, { key: 'isActive', label: '수집 중', type: 'boolean', row: 2 }],
  sorts: [
    { value: 'priority', label: '우선순위순' },
    { value: 'id', label: 'id순' },
  ],
  searchable: false,
  maxPageSize: 1000,
}
