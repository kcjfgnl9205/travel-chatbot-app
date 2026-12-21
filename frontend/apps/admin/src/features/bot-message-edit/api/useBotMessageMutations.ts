import { useMutation, useQueryClient } from '@tanstack/vue-query'

import {
  botMessagesQueryKey,
  replaceBotMessage,
  type BotMessage,
  type BotMessageList,
} from '@/entities/bot-message'
import { apiClient, toApiError } from '@/shared/api'

/** 응답이 고친 뒤의 문구 한 개라, 목록을 다시 받지 않고 그 항목만 바꿔 끼운다. */
function useReplaceInList() {
  const queryClient = useQueryClient()
  return (next: BotMessage) =>
    queryClient.setQueryData<BotMessageList>(botMessagesQueryKey, (list) =>
      list ? { items: replaceBotMessage(list.items, next) } : list,
    )
}

/** 문구 고치기 — 저장 즉시 카톡에 반영된다. 실패 토스트는 중앙 핸들러가 띄운다. */
export function useUpdateBotMessageMutation() {
  const replaceInList = useReplaceInList()
  return useMutation({
    mutationFn: async ({ key, text }: { key: string; text: string }) => {
      const { data, error, response } = await apiClient.PATCH('/api/v1/admin/messages/{key}', {
        params: { path: { key } },
        body: { text },
      })
      if (!data) throw toApiError(error, response.status)
      return data
    },
    onSuccess: replaceInList,
  })
}

/** 기본 문구로 되돌리기 — 고친 적 없는 문구도 성공한다. */
export function useResetBotMessageMutation() {
  const replaceInList = useReplaceInList()
  return useMutation({
    mutationFn: async (key: string) => {
      const { data, error, response } = await apiClient.DELETE('/api/v1/admin/messages/{key}', {
        params: { path: { key } },
      })
      if (!data) throw toApiError(error, response.status)
      return data
    },
    onSuccess: replaceInList,
  })
}
