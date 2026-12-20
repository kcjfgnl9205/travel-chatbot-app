import { useQuery } from '@tanstack/vue-query'
import { computed, toValue, type MaybeRefOrGetter } from 'vue'

import { apiClient, skipErrorToast, toApiError } from '@/shared/api'

import type { PeriodQuery, PositionsQuery } from '../model/types'

/** 통계 쿼리 키의 뿌리 — 통계 전체를 무효화할 때 쓴다. */
export const analyticsQueryKey = ['analytics'] as const

export const overviewQueryKey = (query: PeriodQuery) =>
  [...analyticsQueryKey, 'overview', query] as const
export const dailyQueryKey = (query: PeriodQuery) => [...analyticsQueryKey, 'daily', query] as const
export const positionsQueryKey = (query: PositionsQuery) =>
  [...analyticsQueryKey, 'positions', query] as const

/** 기간 요약 — 발화·추천·클릭 핵심 지표 */
export function useOverviewQuery(query: MaybeRefOrGetter<PeriodQuery>) {
  return useQuery({
    queryKey: computed(() => overviewQueryKey(toValue(query))),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET('/api/v1/admin/analytics/overview', {
        params: { query: toValue(query) },
        headers: skipErrorToast,
      })
      if (!data) throw toApiError(error, response.status)
      return data
    },
  })
}

/** 일별 추이 — 빈 날도 0 으로 채워져 온다 */
export function useDailyQuery(query: MaybeRefOrGetter<PeriodQuery>) {
  return useQuery({
    queryKey: computed(() => dailyQueryKey(toValue(query))),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET('/api/v1/admin/analytics/daily', {
        params: { query: toValue(query) },
        headers: skipErrorToast,
      })
      if (!data) throw toApiError(error, response.status)
      return data
    },
  })
}

/** 카드 줄 위치별 CTR */
export function usePositionsQuery(query: MaybeRefOrGetter<PositionsQuery>) {
  return useQuery({
    queryKey: computed(() => positionsQueryKey(toValue(query))),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET('/api/v1/admin/analytics/positions', {
        params: { query: toValue(query) },
        headers: skipErrorToast,
      })
      if (!data) throw toApiError(error, response.status)
      return data
    },
  })
}
