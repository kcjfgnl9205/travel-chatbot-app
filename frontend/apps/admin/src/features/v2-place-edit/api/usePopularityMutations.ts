import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { placeQueryKey } from '@/entities/v2-place'
import { apiClient, toApiError } from '@/shared/api'

/** 함께 줄 세우는 종류. 관광지를 물으면 바다도 같이 나가므로 한 축이어야 한다. */
export const RERANK_CATEGORIES: ('ATTRACTION' | 'BEACH')[] = ['ATTRACTION', 'BEACH']

/**
 * 시·군 하나의 인기 순위를 다시 매긴다.
 *
 * 인기도는 장소를 받을 때 그 요청 안에서만 매겨져서, 같은 강릉이라도 경포·안목에
 * 1.0 짜리 1등이 따로 생긴다. 조건 없는 질문("강릉 관광지")은 인기도가 점수의 90% 라
 * 그 동점자들이 카드 순서를 흐린다. 이 버튼이 시·군 아래 전부를 한 줄로 다시 세운다.
 *
 * 모델을 한 번 부르므로 몇 초 걸린다. 동네를 골라 놔도 서버가 그 위 시·군으로 올려 잡는다.
 */
export function useRerankPopularity() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (regionId: number) => {
      const { data, error, response } = await apiClient.POST(
        '/api/v2/admin/places/popularity/rerank',
        { body: { regionId, categories: [...RERANK_CATEGORIES] } },
      )
      if (!data) throw toApiError(error, response.status)
      return data
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: placeQueryKey }),
  })
}
