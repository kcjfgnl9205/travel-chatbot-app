import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { onScopeDispose, ref } from 'vue'

import { placeQueryKey } from '@/entities/v2-place'
import { apiClient, toApiError } from '@/shared/api'

/** 위키미디어에서 찾는 종류. 맛집·카페는 거기 사진이 없어 직접 올린다 (서버도 막는다). */
export const FINDABLE_CATEGORIES = ['ATTRACTION', 'BEACH']

/** 한 번에 볼 장소 수. 한 곳에 1~2초라 진행 숫자가 자주 바뀌게 조금씩 끊는다. */
const FILL_LIMIT = '10'

/** 장소 하나의 썸네일. 셋 다 그 자리에서 저장된다 — 따로 PATCH 하지 않는다. */
export function usePlaceImageMutations() {
  const queryClient = useQueryClient()
  const onSuccess = () => queryClient.invalidateQueries({ queryKey: placeQueryKey })

  const upload = useMutation({
    mutationFn: async ({ id, file }: { id: number; file: File }) => {
      const { data, error, response } = await apiClient.POST('/api/v2/admin/places/{id}/image', {
        params: { path: { id } },
        // 명세의 binary 칸은 string 으로 생성된다. 실제로는 File 을 FormData 로 보낸다.
        body: { file: file as unknown as string },
        bodySerializer: (body) => {
          const form = new FormData()
          form.append('file', body.file)
          return form
        },
      })
      if (!data) throw toApiError(error, response.status)
      return data
    },
    onSuccess,
  })

  const find = useMutation({
    mutationFn: async (id: number) => {
      const { data, error, response } = await apiClient.POST(
        '/api/v2/admin/places/{id}/image/find',
        { params: { path: { id } } },
      )
      if (!data) throw toApiError(error, response.status)
      return data
    },
    onSuccess,
  })

  const clear = useMutation({
    mutationFn: async (id: number) => {
      const { data, error, response } = await apiClient.DELETE('/api/v2/admin/places/{id}/image', {
        params: { path: { id } },
      })
      if (!data) throw toApiError(error, response.status)
      return data
    },
    onSuccess,
  })

  return { upload, find, clear }
}

/**
 * 빈 썸네일을 끝까지 이어서 찾는다. 서버는 한 번에 조금씩만 보므로 여기서 반복한다.
 * 멈추거나 화면을 떠나도 그때까지 찾은 것은 저장돼 있고, 다시 누르면 빈 곳만 본다.
 */
export function useFillPlaceImages() {
  const queryClient = useQueryClient()
  const running = ref(false)
  const filled = ref(0)
  const missing = ref(0)
  let stopped = false

  const stop = () => {
    stopped = true
  }
  onScopeDispose(stop)

  async function run(regionId?: string) {
    if (running.value) return
    stopped = false
    running.value = true
    filled.value = 0
    missing.value = 0
    try {
      let afterId: number | null = null
      do {
        const query: Record<string, string> = { limit: FILL_LIMIT }
        if (regionId) query.regionId = regionId
        if (afterId) query.afterId = String(afterId)
        const result = await apiClient.POST('/api/v2/admin/places/images/fill', {
          params: { query },
        })
        if (!result.data) throw toApiError(result.error, result.response.status)
        filled.value += result.data.filled
        missing.value += result.data.missing.length
        afterId = result.data.nextAfterId
      } while (afterId && !stopped)
    } finally {
      running.value = false
      await queryClient.invalidateQueries({ queryKey: placeQueryKey })
    }
  }

  return { running, filled, missing, run, stop }
}
