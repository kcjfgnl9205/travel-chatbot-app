import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { computed, toValue, type MaybeRefOrGetter } from 'vue'

import { apiClient, skipErrorToast, toApiError } from '@/shared/api'

import { V2_RESOURCES } from '../model/resources'

import type {
  Pagination,
  ResourceOptionsSource,
  ResourceRow,
  V2ResourceConfig,
  V2ResourceKey,
} from '../model/types'

/** 표 하나의 쿼리 뿌리 — 고치거나 지운 뒤 한꺼번에 무효화한다. */
export const v2ResourceQueryKey = (key: V2ResourceKey) => ['v2-resource', key] as const

export const v2ResourceListQueryKey = (key: V2ResourceKey, query: Record<string, string>) =>
  [...v2ResourceQueryKey(key), 'list', query] as const

interface ResourcePage {
  items: ResourceRow[]
  pagination: Pagination
}

/**
 * 기준 목록 한 쪽. 조회 실패는 화면 안에 보여 주므로 토스트를 끈다(`rules/60`).
 *
 * 응답의 행 모양은 표마다 다른데 화면은 설정(`columns`)으로만 읽는다 — 공통 모양으로 눕힌다.
 */
export function useV2ResourceListQuery(
  config: MaybeRefOrGetter<V2ResourceConfig>,
  query: MaybeRefOrGetter<Record<string, string>>,
) {
  return useQuery({
    queryKey: computed(() => v2ResourceListQueryKey(toValue(config).key, toValue(query))),
    queryFn: async (): Promise<ResourcePage> => {
      const { data, error, response } = await apiClient.GET(toValue(config).path, {
        params: { query: toValue(query) },
        headers: skipErrorToast,
      })
      if (!data) throw toApiError(error, response.status)
      return { items: data.items as ResourceRow[], pagination: data.pagination }
    },
    placeholderData: keepPreviousData,
  })
}

/** 선택지로 쓸 만큼만 가져온다. 기준 목록은 이 크기를 넘지 않는다. */
const OPTIONS_PAGE_SIZE = '200'

export interface ResourceOption {
  value: string
  label: string
}

/**
 * 다른 표에서 고르는 칸(태그의 종류, 지역의 상위 지역)의 선택지.
 * 설정이 없으면(`null`) 아무것도 부르지 않는다.
 */
export function useV2ResourceOptionsQuery(source: MaybeRefOrGetter<ResourceOptionsSource | null>) {
  return useQuery({
    queryKey: computed(() => ['v2-resource', 'options', toValue(source)] as const),
    enabled: computed(() => toValue(source) !== null),
    queryFn: async (): Promise<ResourceOption[]> => {
      const from = toValue(source)
      if (!from) return []
      const { data, error, response } = await apiClient.GET(V2_RESOURCES[from.resource].path, {
        params: { query: { pageSize: OPTIONS_PAGE_SIZE } },
        headers: skipErrorToast,
      })
      if (!data) throw toApiError(error, response.status)
      return (data.items as ResourceRow[]).map((row) => ({
        value: String(row[from.value] ?? ''),
        label: String(row[from.label] ?? row[from.value] ?? ''),
      }))
    },
    staleTime: 30_000,
  })
}
