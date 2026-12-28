import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { computed, toValue, type MaybeRefOrGetter } from 'vue'

import { apiClient, skipErrorToast, toApiError } from '@/shared/api'

import type { PlacesQuery } from '../model/types'

/** 장소 쿼리 뿌리 — 딸린 것을 하나라도 고치면 목록과 상세를 함께 무효화한다. */
export const placeQueryKey = ['v2-place'] as const
export const placesQueryKey = (query: PlacesQuery) => [...placeQueryKey, 'list', query] as const
export const placeDetailQueryKey = (id: number) => [...placeQueryKey, 'detail', id] as const

export function usePlacesQuery(query: MaybeRefOrGetter<PlacesQuery>) {
  return useQuery({
    queryKey: computed(() => placesQueryKey(toValue(query))),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET('/api/v2/admin/places', {
        params: { query: toValue(query) },
        headers: skipErrorToast,
      })
      if (!data) throw toApiError(error, response.status)
      return data
    },
    placeholderData: keepPreviousData,
  })
}

/** 장소 하나와 딸린 것 전부. 고친 뒤 응답이 그대로 이 캐시를 갱신한다. */
export function usePlaceQuery(id: MaybeRefOrGetter<number>) {
  return useQuery({
    queryKey: computed(() => placeDetailQueryKey(toValue(id))),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET('/api/v2/admin/places/{id}', {
        params: { path: { id: toValue(id) } },
        headers: skipErrorToast,
      })
      if (!data) throw toApiError(error, response.status)
      return data
    },
  })
}
