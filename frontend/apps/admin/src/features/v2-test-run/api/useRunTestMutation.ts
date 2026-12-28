import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { testRunQueryKey } from '@/entities/v2-test-run'
import { apiClient, toApiError } from '@/shared/api'
import type { components } from '@/shared/api'

export type TestRunBody = components['schemas']['V2TestRunBody']

/**
 * 발화 한 번 실행. 카카오와 같은 코드를 타므로 LLM 호출이 들어 있어 몇 초 걸린다.
 * 실패 알림은 중앙 인터셉터가 띄운다(`rules/60`).
 */
export function useRunTestMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (body: TestRunBody) => {
      const { data, error, response } = await apiClient.POST('/api/v2/admin/test-runs', { body })
      if (!data) throw toApiError(error, response.status)
      return data
    },
    // 새 실행이 목록 맨 위에 와야 하고, 새 세션이 생겼을 수도 있다.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: testRunQueryKey }),
  })
}
