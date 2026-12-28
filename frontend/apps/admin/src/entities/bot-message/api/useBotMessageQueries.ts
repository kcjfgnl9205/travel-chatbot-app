import { useQuery } from '@tanstack/vue-query'

import { apiClient, skipErrorToast, toApiError } from '@/shared/api'

/** 봇 문구 쿼리 키의 뿌리 */
export const botMessageQueryKey = ['bot-messages'] as const
export const botMessagesQueryKey = [...botMessageQueryKey, 'list'] as const

/** 고칠 수 있는 문구 전부 — 25개 안팎이라 페이지가 없다 */
export function useBotMessagesQuery() {
  return useQuery({
    queryKey: botMessagesQueryKey,
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET('/api/v1/admin/messages', {
        headers: skipErrorToast,
      })
      if (!data) throw toApiError(error, response.status)
      return data
    },
  })
}
