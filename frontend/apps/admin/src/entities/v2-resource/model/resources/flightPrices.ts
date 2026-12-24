import { ROUTE_COLUMNS, ROUTE_FILTERS } from './flightCommon'

import type { V2ResourceConfig } from '../types'

/**
 * 수집한 항공권 가격. 봇이 채우고 사람은 잘못된 값만 지운다 (설계서 12장).
 * 날짜별 가격(`flight-prices`)은 봇이 아직 쓰지 않아 화면에서 뺐다 — 쓰기 시작하면 되살린다.
 */

export const FLIGHT_MONTH_PRICES: V2ResourceConfig = {
  key: 'flight-month-prices',
  label: '월별 예상가',
  group: '항공권',
  ops: 'read-delete',
  description:
    '수집 배치가 모은 그 달 왕복 3박 1인 최저가. 카드에 나가는 값이 이것이다. 노선 × 달마다 한 줄이라 표가 커지지 않는다. 잘못된 가격만 지운다.',
  path: '/api/v2/admin/flight-month-prices',
  itemPath: '/api/v2/admin/flight-month-prices/{id}',
  idKey: 'id',
  titleKey: 'destCity',
  columns: [
    { key: 'id', label: 'id', align: 'right' },
    ...ROUTE_COLUMNS,
    { key: 'departMonth', label: '월', class: 'whitespace-nowrap' },
    { key: 'nights', label: '박', align: 'right' },
    { key: 'pricePerAdult', label: '1인 가격', align: 'right' },
    { key: 'currency', label: '통화', format: 'code' },
    { key: 'provider', label: '출처', format: 'code' },
    { key: 'fetchedAt', label: '받은 때', format: 'datetime', class: 'whitespace-nowrap' },
  ],
  fields: [],
  filters: [...ROUTE_FILTERS, { key: 'departMonth', label: '월', type: 'month', row: 2 }],
  // 첫 항목이 서버 기본 정렬과 같아야 처음 화면에서 고른 표시가 맞는다
  sorts: [
    { value: 'cheap', label: '월·가격순' },
    { value: 'recent', label: '최근 받은 순' },
  ],
  searchable: false,
}
