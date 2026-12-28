import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { computed, toValue, type MaybeRefOrGetter } from 'vue'

import { apiClient, skipErrorToast, toApiError } from '@/shared/api'

import type { FlightBatchRoute, FlightMonthPrice } from '../model/types'

/**
 * 배치 노선은 서버가 한 장에 1000 줄까지 열어 두었다(다른 표는 100). 225 개쯤이라 한 장이면
 * 끝나고, 넘쳐도 몇 장 더 받을 뿐 빠지지 않는다.
 */
const PAGE_SIZE = 1000
const MAX_PAGES = 4

export const flightQueryKey = ['v2-flight'] as const
export const batchRoutesQueryKey = [...flightQueryKey, 'batch-routes'] as const
export const monthPricesQueryKey = (query: Record<string, string>) =>
  [...flightQueryKey, 'month-prices', query] as const

/**
 * 배치 노선 **전부**. 현황을 세려면 한 장이 아니라 다 있어야 한다.
 * 30초는 묵어도 되는 값이라 화면을 옮겨 다녀도 다시 부르지 않는다.
 */
export function useBatchRoutesQuery() {
  return useQuery({
    queryKey: batchRoutesQueryKey,
    queryFn: async (): Promise<FlightBatchRoute[]> => {
      const rows: FlightBatchRoute[] = []
      for (let page = 1; page <= MAX_PAGES; page += 1) {
        const { data, error, response } = await apiClient.GET('/api/v2/admin/flight-batch-routes', {
          params: { query: { page: String(page), pageSize: String(PAGE_SIZE) } },
          headers: skipErrorToast,
        })
        if (!data) throw toApiError(error, response.status)
        rows.push(...data.items)
        if (!data.pagination.hasNext) break
      }
      return rows
    },
    staleTime: 30_000,
  })
}

export interface MonthPricePage {
  items: FlightMonthPrice[]
  total: number
}

/** 월별 예상가 한 쪽. 조건은 부르는 쪽이 정한다(노선별 보기 / 그 달 싼 곳). */
export function useMonthPricesQuery(
  query: MaybeRefOrGetter<Record<string, string>>,
  enabled: MaybeRefOrGetter<boolean>,
) {
  return useQuery({
    queryKey: computed(() => monthPricesQueryKey(toValue(query))),
    enabled: computed(() => toValue(enabled)),
    queryFn: async (): Promise<MonthPricePage> => {
      const { data, error, response } = await apiClient.GET('/api/v2/admin/flight-month-prices', {
        params: { query: toValue(query) },
        headers: skipErrorToast,
      })
      if (!data) throw toApiError(error, response.status)
      return { items: data.items, total: data.pagination.total }
    },
    placeholderData: keepPreviousData,
  })
}
