import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { attractionQueryKey } from '@/entities/attraction'
import { apiClient, toApiError } from '@/shared/api'

/**
 * 한 도시의 노출 순서를 바꾼다. 배열 순서가 곧 노출 순서이고, **그 도시의 id 를 전부**
 * 보내야 한다 — 빠진 id 는 예전 순서 값이 남아 뒤섞인다.
 */
export function useReorderAttractionsMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (ids: number[]) => {
      const { data, error, response } = await apiClient.POST('/api/v1/admin/attractions/reorder', {
        body: { ids },
      })
      if (!data) throw toApiError(error, response.status)
      return data
    },
    // 관리 목록도 노출 순서로 정렬돼 있어 뿌리 키로 무효화한다.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: attractionQueryKey }),
  })
}
