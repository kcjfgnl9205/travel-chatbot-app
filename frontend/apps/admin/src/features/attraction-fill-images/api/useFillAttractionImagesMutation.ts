import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { attractionQueryKey } from '@/entities/attraction'
import { apiClient, toApiError } from '@/shared/api'

/**
 * 한 도시에서 사진이 빈 관광지만 위키미디어로 채운다 — 사람이 넣은 사진은 건드리지 않는다.
 * 빈 곳 하나당 최대 3번 조회해 느리다. 실패 토스트는 중앙 핸들러가 띄운다.
 */
export function useFillAttractionImagesMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (city: string) => {
      const { data, error, response } = await apiClient.POST('/api/v1/admin/attractions/images', {
        body: { city },
      })
      if (!data) throw toApiError(error, response.status)
      return data
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: attractionQueryKey }),
  })
}
