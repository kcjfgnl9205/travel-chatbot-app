import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { placeQueryKey } from '@/entities/v2-place'
import { apiClient, toApiError } from '@/shared/api'
import type { components } from '@/shared/api'

type Schemas = components['schemas']
export type PlaceCreateBody = Schemas['V2PlaceCreateBody']
export type PlaceUpdateBody = Schemas['V2PlaceUpdateBody']

/**
 * 장소 기본 정보 등록·수정·삭제. 실패 알림은 중앙 인터셉터가 띄운다(`rules/60`).
 *
 * 지우기는 클릭·코스 기록이 그 장소를 가리키면 서버가 409 로 막는다 — 그때는
 * `isActive` 를 꺼서 추천에서만 뺀다.
 */
export function usePlaceMutations() {
  const queryClient = useQueryClient()
  const invalidate = () => queryClient.invalidateQueries({ queryKey: placeQueryKey })

  const create = useMutation({
    mutationFn: async (body: PlaceCreateBody) => {
      const { data, error, response } = await apiClient.POST('/api/v2/admin/places', { body })
      if (!data) throw toApiError(error, response.status)
      return data
    },
    onSuccess: invalidate,
  })

  const update = useMutation({
    mutationFn: async ({ id, body }: { id: number; body: PlaceUpdateBody }) => {
      const { data, error, response } = await apiClient.PATCH('/api/v2/admin/places/{id}', {
        params: { path: { id } },
        body,
      })
      if (!data) throw toApiError(error, response.status)
      return data
    },
    onSuccess: invalidate,
  })

  const remove = useMutation({
    mutationFn: async (id: number) => {
      const { data, error, response } = await apiClient.DELETE('/api/v2/admin/places/{id}', {
        params: { path: { id } },
      })
      if (!data) throw toApiError(error, response.status)
      return data
    },
    onSuccess: invalidate,
  })

  return { create, update, remove }
}
