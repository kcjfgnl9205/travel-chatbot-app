import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { computed, onScopeDispose, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'

import { botMessageQueryKey } from '@/entities/bot-message'
import { apiClient, skipErrorToast, toApiError } from '@/shared/api'

/** 입력이 멈춘 뒤에만 서버에 묻는다(타자마다 요청하지 않게). */
export const PREVIEW_DEBOUNCE_MS = 300

/**
 * 저장하지 않고 검사 + 미리보기. 검사는 저장과 같아서, 여기서 400 이면 저장도 거부된다.
 * 오류는 편집창 아래에 목록으로 보여 주므로 토스트를 띄우지 않는다.
 */
export function useBotMessagePreviewQuery(
  key: MaybeRefOrGetter<string>,
  text: MaybeRefOrGetter<string>,
) {
  const settled = ref(toValue(text))
  let timer: ReturnType<typeof setTimeout> | undefined
  watch(
    () => toValue(text),
    (value) => {
      clearTimeout(timer)
      timer = setTimeout(() => (settled.value = value), PREVIEW_DEBOUNCE_MS)
    },
  )
  onScopeDispose(() => clearTimeout(timer))

  const query = useQuery({
    queryKey: computed(() => [...botMessageQueryKey, 'preview', toValue(key), settled.value]),
    queryFn: async () => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/admin/messages/{key}/preview',
        {
          params: { path: { key: toValue(key) } },
          body: { text: settled.value },
          headers: skipErrorToast,
        },
      )
      if (!data) throw toApiError(error, response.status)
      return data
    },
    // 400 은 다시 물어도 같은 답이다.
    retry: false,
    placeholderData: keepPreviousData,
  })

  /** 아직 지금 입력을 검사하지 못했다(멈추길 기다리는 중이거나 묻는 중) */
  const checking = computed(() => settled.value !== toValue(text) || query.isFetching.value)

  return { ...query, checking }
}
