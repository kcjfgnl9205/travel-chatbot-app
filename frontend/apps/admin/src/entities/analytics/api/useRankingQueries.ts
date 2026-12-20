import { useQuery } from '@tanstack/vue-query'
import { computed, toValue, type MaybeRefOrGetter } from 'vue'

import { apiClient, skipErrorToast, toApiError } from '@/shared/api'

import { analyticsQueryKey } from './useSummaryQueries'

import type {
  TopItemsQuery,
  TopPlacesQuery,
  TopUsersQuery,
  TopUtterancesQuery,
} from '../model/types'

export const topItemsQueryKey = (query: TopItemsQuery) =>
  [...analyticsQueryKey, 'top', 'items', query] as const
export const topPlacesQueryKey = (query: TopPlacesQuery) =>
  [...analyticsQueryKey, 'top', 'places', query] as const
export const topUtterancesQueryKey = (query: TopUtterancesQuery) =>
  [...analyticsQueryKey, 'top', 'utterances', query] as const
export const topUsersQueryKey = (query: TopUsersQuery) =>
  [...analyticsQueryKey, 'top', 'users', query] as const

/** 많이 눌린 항목 (호텔·항공권) */
export function useTopItemsQuery(query: MaybeRefOrGetter<TopItemsQuery>) {
  return useQuery({
    queryKey: computed(() => topItemsQueryKey(toValue(query))),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET('/api/v1/admin/analytics/top/items', {
        params: { query: toValue(query) },
        headers: skipErrorToast,
      })
      if (!data) throw toApiError(error, response.status)
      return data
    },
  })
}

/** 많이 검색한 지역 */
export function useTopPlacesQuery(query: MaybeRefOrGetter<TopPlacesQuery>) {
  return useQuery({
    queryKey: computed(() => topPlacesQueryKey(toValue(query))),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET('/api/v1/admin/analytics/top/places', {
        params: { query: toValue(query) },
        headers: skipErrorToast,
      })
      if (!data) throw toApiError(error, response.status)
      return data
    },
  })
}

/** 자주 나온 문장 */
export function useTopUtterancesQuery(query: MaybeRefOrGetter<TopUtterancesQuery>) {
  return useQuery({
    queryKey: computed(() => topUtterancesQueryKey(toValue(query))),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET(
        '/api/v1/admin/analytics/top/utterances',
        { params: { query: toValue(query) }, headers: skipErrorToast },
      )
      if (!data) throw toApiError(error, response.status)
      return data
    },
  })
}

/** 많이 말한 사용자 */
export function useTopUsersQuery(query: MaybeRefOrGetter<TopUsersQuery>) {
  return useQuery({
    queryKey: computed(() => topUsersQueryKey(toValue(query))),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET('/api/v1/admin/analytics/top/users', {
        params: { query: toValue(query) },
        headers: skipErrorToast,
      })
      if (!data) throw toApiError(error, response.status)
      return data
    },
  })
}
