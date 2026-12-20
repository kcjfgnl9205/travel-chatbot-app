import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { computed, toValue, type MaybeRefOrGetter } from 'vue'

import { apiClient, skipErrorToast, toApiError } from '@/shared/api'

import type { UsersQuery } from '../model/types'

export const userQueryKey = ['users'] as const
export const usersQueryKey = (query: UsersQuery) => [...userQueryKey, 'list', query] as const
export const userDetailQueryKey = (id: string) => [...userQueryKey, 'detail', id] as const

/** 사용자 목록 — 기본은 최근에 말을 건 순 */
export function useUsersQuery(query: MaybeRefOrGetter<UsersQuery>) {
  return useQuery({
    queryKey: computed(() => usersQueryKey(toValue(query))),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET('/api/v1/admin/users', {
        params: { query: toValue(query) },
        headers: skipErrorToast,
      })
      if (!data) throw toApiError(error, response.status)
      return data
    },
    placeholderData: keepPreviousData,
  })
}

/** 사용자 한 명 — 무엇을 물었고 얼마나 눌렀나 */
export function useUserQuery(id: MaybeRefOrGetter<string>) {
  return useQuery({
    queryKey: computed(() => userDetailQueryKey(toValue(id))),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET('/api/v1/admin/users/{id}', {
        params: { path: { id: toValue(id) } },
        headers: skipErrorToast,
      })
      if (!data) throw toApiError(error, response.status)
      return data
    },
    enabled: computed(() => toValue(id) !== ''),
  })
}
