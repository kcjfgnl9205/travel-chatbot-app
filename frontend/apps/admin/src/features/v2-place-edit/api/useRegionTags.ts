import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import { v2ResourceQueryKey } from '@/entities/v2-resource'
import { apiClient, skipErrorToast, toApiError } from '@/shared/api'

import type { TagInput } from '../lib/tagSelection'

const regionTagsQueryKey = (id: number) => [...v2ResourceQueryKey('regions'), 'tags', id] as const

/**
 * 지역 하나의 태그. 저장은 통째로 바꾼다(PUT).
 *
 * ⚠️ 캐시를 남기지 않는다(`gcTime: 0`). 창은 처음 받은 값에서 고르기 시작하므로, 묵은 값으로
 *    열리면 저장할 때 그 사이 붙은 태그를 지운다.
 */
export function useRegionTags(regionId: number) {
  const queryClient = useQueryClient()
  const path = { params: { path: { id: regionId } } }

  const query = useQuery({
    queryKey: regionTagsQueryKey(regionId),
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET('/api/v2/admin/regions/{id}/tags', {
        ...path,
        headers: skipErrorToast,
      })
      if (!data) throw toApiError(error, response.status)
      return data.tags
    },
    gcTime: 0,
    refetchOnWindowFocus: false,
  })

  const save = useMutation({
    mutationFn: async (tags: TagInput[]) => {
      const { data, error, response } = await apiClient.PUT('/api/v2/admin/regions/{id}/tags', {
        ...path,
        body: { tags },
      })
      if (!data) throw toApiError(error, response.status)
      return data
    },
    onSuccess: (data) => queryClient.setQueryData(regionTagsQueryKey(regionId), data.tags),
  })

  return { query, save }
}
