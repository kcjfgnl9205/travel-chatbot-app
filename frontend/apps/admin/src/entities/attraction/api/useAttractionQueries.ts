import { useQuery } from '@tanstack/vue-query'
import { computed, toValue, type MaybeRefOrGetter } from 'vue'

import { apiClient, toApiError } from '@/shared/api'

import type { AttractionStatsQuery, AttractionsQuery } from '../model/types'

export const attractionQueryKey = ['attractions'] as const

export const attractionsQueryKey = (query: AttractionsQuery) =>
  [...attractionQueryKey, 'list', query] as const
export const attractionStatsQueryKey = (query: AttractionStatsQuery) =>
  [...attractionQueryKey, 'stats', query] as const

/** 한 도시의 관광지 — 카드 노출 순서대로 */
export function useAttractionsQuery(query: MaybeRefOrGetter<AttractionsQuery>) {
  return useQuery({
    queryKey: computed(() => attractionsQueryKey(toValue(query))),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET('/api/v1/admin/attractions', {
        params: { query: toValue(query) },
      })
      if (!data) throw toApiError(error, response.status)
      return data
    },
    enabled: computed(() => toValue(query).city.trim() !== ''),
  })
}

/** 많이 눌린 관광지 — 도시를 비우면 전체 */
export function useAttractionStatsQuery(query: MaybeRefOrGetter<AttractionStatsQuery>) {
  return useQuery({
    queryKey: computed(() => attractionStatsQueryKey(toValue(query))),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET('/api/v1/admin/attractions/stats', {
        params: { query: toValue(query) },
      })
      if (!data) throw toApiError(error, response.status)
      return data
    },
  })
}
