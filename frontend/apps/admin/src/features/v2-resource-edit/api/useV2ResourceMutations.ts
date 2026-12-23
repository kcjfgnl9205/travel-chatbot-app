import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { toValue, type MaybeRefOrGetter } from 'vue'

import {
  v2ResourceQueryKey,
  type ResourceBody,
  type V2ResourceConfig,
} from '@/entities/v2-resource'
import { apiClient, toApiError } from '@/shared/api'

/**
 * 기준 목록 등록·수정·삭제. 실패 알림은 중앙 인터셉터가 띄우고(`rules/60`),
 * 성공 문구는 부른 쪽이 띄운다.
 */
export function useV2ResourceMutations(config: MaybeRefOrGetter<V2ResourceConfig>) {
  const queryClient = useQueryClient()
  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: v2ResourceQueryKey(toValue(config).key) })

  const create = useMutation({
    mutationFn: async (body: ResourceBody) => {
      // 폼이 만든 값은 설정(`fields`)에서 나와 TS 가 어느 표의 본문인지 좁히지 못한다.
      // 경로와 본문이 맞는지는 설정과 서버(400 에 칸별 이유)가 지킨다.
      const { data, error, response } = await apiClient.POST(toValue(config).path, {
        body: body as never,
      })
      if (!data) throw toApiError(error, response.status)
      return data
    },
    onSuccess: invalidate,
  })

  const update = useMutation({
    mutationFn: async ({ id, body }: { id: string; body: ResourceBody }) => {
      const { data, error, response } = await apiClient.PATCH(toValue(config).itemPath, {
        params: { path: { id } },
        body,
      })
      if (!data) throw toApiError(error, response.status)
      return data
    },
    onSuccess: invalidate,
  })

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { data, error, response } = await apiClient.DELETE(toValue(config).itemPath, {
        params: { path: { id } },
      })
      if (!data) throw toApiError(error, response.status)
      return data
    },
    onSuccess: invalidate,
  })

  return { create, update, remove }
}
