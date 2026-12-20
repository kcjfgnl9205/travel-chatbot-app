import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { computed, toValue, type MaybeRefOrGetter } from 'vue'

import { apiClient, skipErrorToast, toApiError } from '@/shared/api'

import type { AttractionCitiesQuery, AttractionsQuery } from '../model/types'

/** 관광지 쿼리 키의 뿌리 — 등록·수정·삭제·순서 변경 뒤 한꺼번에 무효화한다. */
export const attractionQueryKey = ['attractions'] as const

export const attractionsQueryKey = (query: AttractionsQuery) =>
  [...attractionQueryKey, 'list', query] as const
export const attractionCountriesQueryKey = [...attractionQueryKey, 'countries'] as const
export const attractionCitiesQueryKey = (query: AttractionCitiesQuery) =>
  [...attractionQueryKey, 'cities', query] as const
export const attractionOrderQueryKey = (cityId: number) =>
  [...attractionQueryKey, 'order', cityId] as const

/** 관리 탭 목록 — 도시 이름 → 노출 순서 → 이름 순, 페이지 */
export function useAttractionsQuery(query: MaybeRefOrGetter<AttractionsQuery>) {
  return useQuery({
    queryKey: computed(() => attractionsQueryKey(toValue(query))),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET('/api/v1/admin/attractions', {
        params: { query: toValue(query) },
        headers: skipErrorToast,
      })
      if (!data) throw toApiError(error, response.status)
      return data
    },
    placeholderData: keepPreviousData,
  })
}

/** 관광지가 등록된 나라 — 관광지가 많은 나라부터, 페이지 없음 */
export function useAttractionCountriesQuery() {
  return useQuery({
    queryKey: attractionCountriesQueryKey,
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET('/api/v1/admin/attractions/countries', {
        headers: skipErrorToast,
      })
      if (!data) throw toApiError(error, response.status)
      return data.items
    },
    staleTime: 5 * 60 * 1000,
  })
}

/** 관광지가 등록된 도시 — `country` 로 나라 안의 도시만 */
export function useAttractionCitiesQuery(
  query: MaybeRefOrGetter<AttractionCitiesQuery>,
  enabled: MaybeRefOrGetter<boolean> = true,
) {
  return useQuery({
    queryKey: computed(() => attractionCitiesQueryKey(toValue(query))),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET('/api/v1/admin/attractions/cities', {
        params: { query: toValue(query) },
        headers: skipErrorToast,
      })
      if (!data) throw toApiError(error, response.status)
      return data
    },
    // 도시 목록은 자주 바뀌지 않는다 — 탭을 오갈 때마다 다시 받지 않는다.
    staleTime: 5 * 60 * 1000,
    enabled: computed(() => toValue(enabled)),
  })
}

/** 한 도시가 카톡 카드에 실제로 나가는 순서 — 페이지 없이 전부 */
export function useAttractionOrderQuery(cityId: MaybeRefOrGetter<number | undefined>) {
  return useQuery({
    queryKey: computed(() => attractionOrderQueryKey(toValue(cityId) ?? 0)),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET('/api/v1/admin/attractions/order', {
        params: { query: { cityId: toValue(cityId) } },
        headers: skipErrorToast,
      })
      if (!data) throw toApiError(error, response.status)
      return data
    },
    enabled: computed(() => toValue(cityId) !== undefined),
  })
}
