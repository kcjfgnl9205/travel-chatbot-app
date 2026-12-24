import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { computed, toValue, type MaybeRefOrGetter } from 'vue'

import { apiClient, skipErrorToast, toApiError } from '@/shared/api'

import { formatCountry } from '../lib/formatCell'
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

/**
 * 한 장에 받을 수 있는 가장 큰 수. 서버는 이걸 넘기면 **조용히 자르지 않고 400 으로 막는다**
 * (`common/pagination.ts`) — 넘겨 받은 줄 알고 그리면 데이터가 빠진 걸 아무도 모르기 때문이다.
 */
const MAX_PAGE_SIZE = 100

/** 선택지로 받아 올 장 수의 한계. 항공 도시가 226 개라 한 장으로는 모자란다. */
const MAX_PAGES = 6

export interface ResourceOption {
  value: string
  label: string
}

/** 기준 목록 한 표를 끝까지 받는다. 장 수는 `MAX_PAGES` 에서 끊는다. */
async function fetchAll(
  path: V2ResourceConfig['path'],
  query: Record<string, string> = {},
): Promise<ResourceRow[]> {
  const rows: ResourceRow[] = []
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const { data, error, response } = await apiClient.GET(path, {
      params: { query: { ...query, page: String(page), pageSize: String(MAX_PAGE_SIZE) } },
      headers: skipErrorToast,
    })
    if (!data) throw toApiError(error, response.status)
    rows.push(...(data.items as ResourceRow[]))
    if (!data.pagination.hasNext) break
  }
  return rows
}

/**
 * 행을 선택지로 바꾼다. 나라처럼 여러 행이 같은 값을 가지면 한 번만 두고,
 * 빈 값은 "비움" 과 겹치므로 뺀다.
 */
function toOptions(rows: ResourceRow[], from: ResourceOptionsSource): ResourceOption[] {
  const seen = new Map<string, ResourceOption>()
  for (const row of rows) {
    const value = String(row[from.value] ?? '')
    if (!value || seen.has(value)) continue
    const label = String(row[from.label] ?? value)
    seen.set(value, { value, label: from.labelFormat === 'country' ? formatCountry(label) : label })
  }
  return [...seen.values()]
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
      const rows = await fetchAll(V2_RESOURCES[from.resource].path, from.query)
      return toOptions(rows, from)
    },
    staleTime: 30_000,
  })
}
