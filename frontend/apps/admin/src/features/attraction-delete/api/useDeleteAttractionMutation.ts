import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { attractionQueryKey } from '@/entities/attraction'
import { apiClient, toApiError } from '@/shared/api'

/** 관광지 삭제. 실패 토스트는 중앙 핸들러가 띄운다. */
export function useDeleteAttractionMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (id: number) => {
      const { data, error, response } = await apiClient.DELETE('/api/v1/admin/attractions/{id}', {
        params: { path: { id } },
      })
      if (!data) throw toApiError(error, response.status)
      return data
    },
    // 목록·노출 순서·통계 모두 그 관광지를 담고 있을 수 있어 뿌리 키로 무효화한다.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: attractionQueryKey }),
  })
}
