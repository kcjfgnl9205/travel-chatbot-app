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
 * 메타데이터 한 쪽. 조회 실패는 화면 안에 보여 주므로 토스트를 끈다(`rules/60`).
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
 * 한 장에 받을 수 있는 기본 상한. 서버는 이걸 넘기면 **조용히 자르지 않고 400 으로 막는다**
 * (`common/pagination.ts`) — 표마다 더 연 곳은 설정의 `maxPageSize` 를 따른다.
 */
const DEFAULT_MAX_PAGE_SIZE = 100

/**
 * 선택지로 받아 올 장 수의 한계. 큰 표(지역·도시)는 한 장에 1000 줄이라 보통 한 장이면 끝난다.
 * 넘치면 나머지 장은 한꺼번에 받으므로 장 수가 늘어도 기다리는 시간은 거의 그대로다.
 */
const MAX_PAGES = 20

/**
 * 메타데이터는 사람이 가끔 고치는 값이고, 고치면 `v2ResourceQueryKey` 로 무효화된다.
 * 그래서 창에 돌아올 때마다·쪽을 넘길 때마다 다시 받을 까닭이 없다.
 */
const OPTIONS_STALE_TIME = 5 * 60_000

export interface ResourceOption {
  value: string
  label: string
}

/**
 * 메타데이터 한 표를 끝까지 받는다. 첫 장에서 전체 장 수를 알면 나머지는 한꺼번에 받는다 —
 * 한 장씩 차례로 받으면 장 수만큼 기다린다.
 */
async function fetchAll(
  config: V2ResourceConfig,
  query: Record<string, string> = {},
): Promise<ResourceRow[]> {
  const pageSize = String(config.maxPageSize ?? DEFAULT_MAX_PAGE_SIZE)
  const fetchPage = async (page: number) => {
    const { data, error, response } = await apiClient.GET(config.path, {
      params: { query: { ...query, page: String(page), pageSize } },
      headers: skipErrorToast,
    })
    if (!data) throw toApiError(error, response.status)
    return data
  }
  const first = await fetchPage(1)
  const last = Math.min(first.pagination.totalPages, MAX_PAGES)
  const rest = await Promise.all(
    Array.from({ length: Math.max(last - 1, 0) }, (_, i) => fetchPage(i + 2)),
  )
  return [first, ...rest].flatMap((page) => page.items as ResourceRow[])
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
 *
 * ⚠️ **캐시는 선택지가 아니라 표의 행 단위다.** 나라·도시처럼 같은 표에서 모양만 다른
 *    선택지를 뽑아도 한 번만 받는다. 키가 표의 뿌리(`v2ResourceQueryKey`) 아래라 그 표를
 *    고치면 선택지도 함께 새로 받는다.
 */
export function useV2ResourceOptionsQuery(source: MaybeRefOrGetter<ResourceOptionsSource | null>) {
  const query = useQuery({
    queryKey: computed(() => {
      const from = toValue(source)
      return from
        ? ([...v2ResourceQueryKey(from.resource), 'all', from.query ?? {}] as const)
        : (['v2-resource', 'none'] as const)
    }),
    enabled: computed(() => toValue(source) !== null),
    queryFn: async (): Promise<ResourceRow[]> => {
      const from = toValue(source)
      return from ? fetchAll(V2_RESOURCES[from.resource], from.query) : []
    },
    staleTime: OPTIONS_STALE_TIME,
    refetchOnWindowFocus: false,
  })
  const data = computed(() => {
    const from = toValue(source)
    return query.data.value && from ? toOptions(query.data.value, from) : undefined
  })
  return { ...query, data }
}
