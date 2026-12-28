import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { computed, toValue, type MaybeRefOrGetter } from 'vue'

import { apiClient, skipErrorToast, toApiError } from '@/shared/api'

import { attractionQueryKey } from './useAttractionQueries'

import type { AttractionDailyQuery, AttractionStatsQuery } from '../model/types'

export const attractionStatsQueryKey = (query: AttractionStatsQuery) =>
  [...attractionQueryKey, 'stats', query] as const
export const attractionDailyQueryKey = (id: number, query: AttractionDailyQuery) =>
  [...attractionQueryKey, 'daily', id, query] as const

/** 기간 동안 많이 눌린 관광지 — 페이지. 기간 통계는 API 배포일부터 쌓인다. */
export function useAttractionStatsQuery(query: MaybeRefOrGetter<AttractionStatsQuery>) {
  return useQuery({
    queryKey: computed(() => attractionStatsQueryKey(toValue(query))),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET('/api/v1/admin/attractions/stats', {
        params: { query: toValue(query) },
        headers: skipErrorToast,
      })
      if (!data) throw toApiError(error, response.status)
      return data
    },
    placeholderData: keepPreviousData,
  })
}

/** 한 곳의 날짜별 노출·클릭 — 빈 날도 0 으로 채워 온다 */
export function useAttractionDailyQuery(
  id: MaybeRefOrGetter<number | undefined>,
  query: MaybeRefOrGetter<AttractionDailyQuery>,
) {
  return useQuery({
    queryKey: computed(() => attractionDailyQueryKey(toValue(id) ?? 0, toValue(query))),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET(
        '/api/v1/admin/attractions/{id}/daily',
        {
          params: { path: { id: toValue(id) ?? 0 }, query: toValue(query) },
          headers: skipErrorToast,
        },
      )
      if (!data) throw toApiError(error, response.status)
      return data
    },
    enabled: computed(() => toValue(id) !== undefined),
  })
}
