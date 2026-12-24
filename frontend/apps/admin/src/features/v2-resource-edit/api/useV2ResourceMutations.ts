import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { toValue, type MaybeRefOrGetter } from 'vue'

import {
  v2ResourceQueryKey,
  type ResourceBody,
  type V2ResourceConfig,
} from '@/entities/v2-resource'
import { apiClient, toApiError } from '@/shared/api'

/**
 * 설정이 그 동작을 열어 두지 않았으면 화면이 단추를 그리지 않는다. 그래도 불렸다면
 * 설정과 화면이 어긋난 것이라, 조용히 넘기지 않고 바로 터뜨린다.
 */
function assertOps(config: V2ResourceConfig, allowed: V2ResourceConfig['ops'][]) {
  if (!allowed.includes(config.ops)) {
    throw new Error(`'${config.label}' 표에는 그 동작이 열려 있지 않다 (ops: ${config.ops})`)
  }
}

/**
 * 메타데이터 등록·수정·삭제. 실패 알림은 중앙 인터셉터가 띄우고(`rules/60`),
 * 성공 문구는 부른 쪽이 띄운다.
 */
export function useV2ResourceMutations(config: MaybeRefOrGetter<V2ResourceConfig>) {
  const queryClient = useQueryClient()
  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: v2ResourceQueryKey(toValue(config).key) })

  const create = useMutation({
    mutationFn: async (body: ResourceBody) => {
      const resolved = toValue(config)
      assertOps(resolved, ['full'])
      if (resolved.ops !== 'full') return null
      // 폼이 만든 값은 설정(`fields`)에서 나와 TS 가 어느 표의 본문인지 좁히지 못한다.
      // 경로와 본문이 맞는지는 설정과 서버(400 에 칸별 이유)가 지킨다.
      const { data, error, response } = await apiClient.POST(resolved.path, { body: body as never })
      if (!data) throw toApiError(error, response.status)
      return data
    },
    onSuccess: invalidate,
  })

  const update = useMutation({
    mutationFn: async ({ id, body }: { id: string; body: ResourceBody }) => {
      const resolved = toValue(config)
      assertOps(resolved, ['full'])
      if (resolved.ops !== 'full') return null
      const { data, error, response } = await apiClient.PATCH(resolved.itemPath, {
        params: { path: { id } },
        body,
      })
      if (!data) throw toApiError(error, response.status)
      return data
    },
    onSuccess: invalidate,
  })

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const resolved = toValue(config)
      assertOps(resolved, ['full', 'read-delete'])
      if (resolved.ops === 'read') return null
      const { data, error, response } = await apiClient.DELETE(resolved.itemPath, {
        params: { path: { id } },
      })
      if (!data) throw toApiError(error, response.status)
      return data
    },
    onSuccess: invalidate,
  })

  return { create, update, remove }
}
