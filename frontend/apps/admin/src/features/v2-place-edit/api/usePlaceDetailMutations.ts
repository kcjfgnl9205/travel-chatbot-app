import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { placeQueryKey } from '@/entities/v2-place'
import { apiClient, toApiError } from '@/shared/api'
import type { components } from '@/shared/api'

type Schemas = components['schemas']
export type StayBody = Schemas['V2StayDetailBody']
export type AttractionBody = Schemas['V2AttractionDetailBody']
export type HoursBody = Schemas['V2PlaceHoursBody']
export type TagsBody = Schemas['V2PlaceTagsBody']
export type FacilitiesBody = Schemas['V2PlaceFacilitiesBody']

/** 응답 봉투를 벗긴다 — 딸린 것 일곱 군데가 같은 모양이라 한 곳에 둔다. */
async function unwrap<T>(
  call: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  const { data, error, response } = await call
  if (!data) throw toApiError(error, response.status)
  return data
}

const at = (id: number) => ({ params: { path: { id } } })

const api = {
  saveStay: (id: number, body: StayBody) =>
    unwrap(apiClient.PUT('/api/v2/admin/places/{id}/stay', { ...at(id), body })),
  removeStay: (id: number) => unwrap(apiClient.DELETE('/api/v2/admin/places/{id}/stay', at(id))),
  saveAttraction: (id: number, body: AttractionBody) =>
    unwrap(apiClient.PUT('/api/v2/admin/places/{id}/attraction', { ...at(id), body })),
  removeAttraction: (id: number) =>
    unwrap(apiClient.DELETE('/api/v2/admin/places/{id}/attraction', at(id))),
  saveHours: (id: number, body: HoursBody) =>
    unwrap(apiClient.PUT('/api/v2/admin/places/{id}/hours', { ...at(id), body })),
  saveTags: (id: number, body: TagsBody) =>
    unwrap(apiClient.PUT('/api/v2/admin/places/{id}/tags', { ...at(id), body })),
  saveFacilities: (id: number, body: FacilitiesBody) =>
    unwrap(apiClient.PUT('/api/v2/admin/places/{id}/facilities', { ...at(id), body })),
}

/**
 * 장소에 딸린 것들. 영업시간·태그·시설은 **통째로 바꾼다**(PUT) — 보낸 것만 남으므로
 * 화면은 늘 전체 목록을 들고 있다가 그대로 보낸다.
 */
export function usePlaceDetailMutations(placeId: () => number) {
  const queryClient = useQueryClient()
  const onSuccess = () => queryClient.invalidateQueries({ queryKey: placeQueryKey })

  return {
    saveStay: useMutation({ mutationFn: (b: StayBody) => api.saveStay(placeId(), b), onSuccess }),
    removeStay: useMutation({ mutationFn: () => api.removeStay(placeId()), onSuccess }),
    saveAttraction: useMutation({
      mutationFn: (b: AttractionBody) => api.saveAttraction(placeId(), b),
      onSuccess,
    }),
    removeAttraction: useMutation({ mutationFn: () => api.removeAttraction(placeId()), onSuccess }),
    saveHours: useMutation({
      mutationFn: (b: HoursBody) => api.saveHours(placeId(), b),
      onSuccess,
    }),
    saveTags: useMutation({ mutationFn: (b: TagsBody) => api.saveTags(placeId(), b), onSuccess }),
    saveFacilities: useMutation({
      mutationFn: (b: FacilitiesBody) => api.saveFacilities(placeId(), b),
      onSuccess,
    }),
  }
}
