import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { computed, toValue, type MaybeRefOrGetter } from 'vue'

import { apiClient, skipErrorToast, toApiError } from '@/shared/api'

import { analyticsQueryKey } from './useSummaryQueries'

import type { MessagesQuery } from '../model/types'

export const messagesQueryKey = (query: MessagesQuery) =>
  [...analyticsQueryKey, 'messages', query] as const
export const messageQueryKey = (id: string) => [...analyticsQueryKey, 'message', id] as const

/** 발화 목록 — 최신순, page(1부터)/pageSize 페이지 */
export function useMessagesQuery(query: MaybeRefOrGetter<MessagesQuery>) {
  return useQuery({
    queryKey: computed(() => messagesQueryKey(toValue(query))),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET('/api/v1/admin/analytics/messages', {
        params: { query: toValue(query) },
        headers: skipErrorToast,
      })
      if (!data) throw toApiError(error, response.status)
      return data
    },
    // 쪽·필터를 바꿀 때 표가 비었다가 다시 차지 않게 직전 결과를 들고 있는다.
    placeholderData: keepPreviousData,
  })
}

/** 발화 한 건 — 나간 카드의 줄과 줄마다의 클릭 */
export function useMessageQuery(id: MaybeRefOrGetter<string>) {
  return useQuery({
    queryKey: computed(() => messageQueryKey(toValue(id))),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET(
        '/api/v1/admin/analytics/messages/{id}',
        { params: { path: { id: toValue(id) } }, headers: skipErrorToast },
      )
      if (!data) throw toApiError(error, response.status)
      return data
    },
    enabled: computed(() => toValue(id) !== ''),
  })
}
