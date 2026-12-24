import type { ResourceColumn, ResourceField, ResourceOptionsSource } from '../types'

/** 배치 노선·월별 예상가가 함께 쓰는 출발/도착 칸. 노선은 공항이 아니라 도시 코드로 적는다. */

/** 항공권 도시에 적힌 나라들. 나라 코드가 빈 도시는 빠진다. */
const COUNTRY_OPTIONS: ResourceOptionsSource = {
  resource: 'flight-cities',
  value: 'countryCode',
  label: 'countryCode',
  labelFormat: 'country',
}

export const CITY_OPTIONS: ResourceOptionsSource = {
  resource: 'flight-cities',
  value: 'code',
  label: 'name',
}

/** 출발·도착 열. "서울 (SEL)" 처럼 이름 뒤에 코드를 붙인다. */
export const ROUTE_COLUMNS: ResourceColumn[] = [
  {
    key: 'originCity',
    label: '출발',
    labelsFrom: CITY_OPTIONS,
    withValue: true,
    class: 'whitespace-nowrap',
  },
  {
    key: 'destCity',
    label: '도착',
    labelsFrom: CITY_OPTIONS,
    withValue: true,
    class: 'whitespace-nowrap',
  },
]

/**
 * 출발 줄(나라 → 도시)과 도착 줄(나라 → 도시). 셋째 줄부터는 표마다 붙인다.
 * 나라는 도시 칸의 선택지만 좁힌다 — 서버는 나라로 거르지 않는다.
 */
export const ROUTE_FILTERS: ResourceField[] = [
  {
    key: 'originCountry',
    label: '출발 나라',
    type: 'text',
    optionsFrom: COUNTRY_OPTIONS,
    localOnly: true,
    row: 0,
  },
  {
    key: 'originCity',
    label: '출발 도시',
    type: 'text',
    optionsFrom: { ...CITY_OPTIONS, queryFrom: { countryCode: 'originCountry' } },
    row: 0,
  },
  {
    key: 'destCountry',
    label: '도착 나라',
    type: 'text',
    optionsFrom: COUNTRY_OPTIONS,
    localOnly: true,
    row: 1,
  },
  {
    key: 'destCity',
    label: '도착 도시',
    type: 'text',
    optionsFrom: { ...CITY_OPTIONS, queryFrom: { countryCode: 'destCountry' } },
    row: 1,
  },
]
