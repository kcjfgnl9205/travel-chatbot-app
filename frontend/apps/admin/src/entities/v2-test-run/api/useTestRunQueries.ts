import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { computed, toValue, type MaybeRefOrGetter } from 'vue'

import { apiClient, skipErrorToast, toApiError } from '@/shared/api'

import type { TestRunsQuery, TestSessionsQuery } from '../model/types'

/** 발화 테스트 쿼리 뿌리 — 한 번 실행하면 목록과 세션을 함께 무효화한다. */
export const testRunQueryKey = ['v2-test-run'] as const
export const testRunsQueryKey = (query: TestRunsQuery) =>
  [...testRunQueryKey, 'runs', query] as const
export const testRunDetailQueryKey = (id: string) => [...testRunQueryKey, 'run', id] as const
export const testSessionsQueryKey = (query: TestSessionsQuery) =>
  [...testRunQueryKey, 'sessions', query] as const

/** 실행 기록. 세션을 고르면 그 세션 것만, 비우면 전부. */
export function useTestRunsQuery(
  query: MaybeRefOrGetter<TestRunsQuery>,
  options: { enabled?: MaybeRefOrGetter<boolean> } = {},
) {
  return useQuery({
    queryKey: computed(() => testRunsQueryKey(toValue(query))),
    enabled: computed(() => toValue(options.enabled ?? true)),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET('/api/v2/admin/test-runs', {
        params: { query: toValue(query) },
        headers: skipErrorToast,
      })
      if (!data) throw toApiError(error, response.status)
      return data
    },
    placeholderData: keepPreviousData,
  })
}

/** 실행 하나 — 분석 결과와 과정 전부. */
export function useTestRunQuery(id: MaybeRefOrGetter<string>) {
  return useQuery({
    queryKey: computed(() => testRunDetailQueryKey(toValue(id))),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET('/api/v2/admin/test-runs/{id}', {
        params: { path: { id: toValue(id) } },
        headers: skipErrorToast,
      })
      if (!data) throw toApiError(error, response.status)
      return data
    },
  })
}

/** 이어서 할 세션을 고르는 목록. 최근 것부터. */
export function useTestSessionsQuery(query: MaybeRefOrGetter<TestSessionsQuery>) {
  return useQuery({
    queryKey: computed(() => testSessionsQueryKey(toValue(query))),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET('/api/v2/admin/test-sessions', {
        params: { query: toValue(query) },
        headers: skipErrorToast,
      })
      if (!data) throw toApiError(error, response.status)
      return data
    },
    placeholderData: keepPreviousData,
  })
}
