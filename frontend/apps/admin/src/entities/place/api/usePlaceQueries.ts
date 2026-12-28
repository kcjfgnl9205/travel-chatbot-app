import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { computed, toValue, type MaybeRefOrGetter } from 'vue'

import { apiClient, skipErrorToast, toApiError } from '@/shared/api'

import type { PlacesQuery } from '../model/types'

/** 지역 쿼리 키의 뿌리 — 나라를 고친 뒤 한꺼번에 무효화한다. */
export const placeQueryKey = ['places'] as const
export const placesQueryKey = (query: PlacesQuery) => [...placeQueryKey, 'list', query] as const

/** 지역 목록 — 이름순, 페이지 */
export function usePlacesQuery(query: MaybeRefOrGetter<PlacesQuery>) {
  return useQuery({
    queryKey: computed(() => placesQueryKey(toValue(query))),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET('/api/v1/admin/places', {
        params: { query: toValue(query) },
        headers: skipErrorToast,
      })
      if (!data) throw toApiError(error, response.status)
      return data
    },
    placeholderData: keepPreviousData,
  })
}
