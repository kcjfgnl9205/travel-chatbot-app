import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { attractionQueryKey } from '@/entities/attraction'
import { apiClient, toApiError } from '@/shared/api'

import type { AttractionPatch } from '../lib/form'

/** 관광지 수정 — 보낸 칸만 바뀌고 null 은 지운다. 실패 토스트는 중앙 핸들러가 띄운다. */
export function useUpdateAttractionMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ id, patch }: { id: number; patch: AttractionPatch }) => {
      const { data, error, response } = await apiClient.PATCH('/api/v1/admin/attractions/{id}', {
        params: { path: { id } },
        body: patch,
      })
      if (!data) throw toApiError(error, response.status)
      return data
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: attractionQueryKey }),
  })
}
