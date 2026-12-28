import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { placeQueryKey } from '@/entities/v2-place'
import { apiClient, toApiError } from '@/shared/api'

/** 한 번에 채울 장소 수. 임베딩은 장소마다 LLM 을 한 번 부르므로 조금씩 끊는다. */
export const FILL_LIMIT = '20'

/**
 * 태그 다시 생성과 임베딩. 둘 다 LLM 을 부르므로 몇 초 걸린다 — 화면은 "도는 중" 을
 * 보여 주고 기다린다.
 *
 * 태그를 다시 생성해도 **사람이 고친 태그(MANUAL)는 살아남는다**.
 */
export function useEmbeddingMutations() {
  const queryClient = useQueryClient()
  const invalidate = () => queryClient.invalidateQueries({ queryKey: placeQueryKey })

  const generateTags = useMutation({
    mutationFn: async (id: number) => {
      const { data, error, response } = await apiClient.POST(
        '/api/v2/admin/places/{id}/tags/generate',
        { params: { path: { id } } },
      )
      if (!data) throw toApiError(error, response.status)
      return data
    },
    onSuccess: invalidate,
  })

  const rebuildEmbedding = useMutation({
    mutationFn: async (id: number) => {
      const { data, error, response } = await apiClient.POST(
        '/api/v2/admin/places/{id}/embedding',
        { params: { path: { id } } },
      )
      if (!data) throw toApiError(error, response.status)
      return data
    },
    onSuccess: invalidate,
  })

  const fillEmbeddings = useMutation({
    mutationFn: async () => {
      const { data, error, response } = await apiClient.POST(
        '/api/v2/admin/places/embeddings/fill',
        { params: { query: { limit: FILL_LIMIT } } },
      )
      if (!data) throw toApiError(error, response.status)
      return data
    },
    onSuccess: invalidate,
  })

  return { generateTags, rebuildEmbedding, fillEmbeddings }
}
