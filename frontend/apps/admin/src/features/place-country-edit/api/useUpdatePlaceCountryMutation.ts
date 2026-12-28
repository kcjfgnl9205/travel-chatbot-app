import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { attractionQueryKey } from '@/entities/attraction'
import { placeQueryKey } from '@/entities/place'
import { apiClient, toApiError } from '@/shared/api'

/** 지역의 나라만 고친다. null 이면 나라 미상. 실패 토스트는 중앙 핸들러가 띄운다. */
export function useUpdatePlaceCountryMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ id, countryCode }: { id: number; countryCode: string | null }) => {
      const { data, error, response } = await apiClient.PATCH('/api/v1/admin/places/{id}', {
        params: { path: { id } },
        body: { countryCode },
      })
      if (!data) throw toApiError(error, response.status)
      return data
    },
    // 관광지 탭의 나라 → 도시 목록도 이 값으로 묶이므로 함께 새로 받는다.
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: placeQueryKey }),
        queryClient.invalidateQueries({ queryKey: attractionQueryKey }),
      ]),
  })
}
