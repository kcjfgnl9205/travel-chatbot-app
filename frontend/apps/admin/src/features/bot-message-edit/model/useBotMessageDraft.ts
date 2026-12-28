import { computed, ref, watch } from 'vue'

import type { BotMessage } from '@/entities/bot-message'
import { toApiError } from '@/shared/api'

import { useBotMessagePreviewQuery } from '../api/useBotMessagePreviewQuery'

/** 문구 하나의 입력값과 서버 검사(미리보기) 상태. 카드는 제목·본문마다 하나씩 쓴다. */
export function useBotMessageDraft(source: () => BotMessage) {
  const message = computed(source)
  const draft = ref(message.value.text)
  // 저장·되돌리기 응답이 오면 서버가 다듬은 문구(앞뒤 공백 제거)로 편집창을 맞춘다.
  watch(
    () => message.value.text,
    (text) => (draft.value = text),
  )

  const { data, error, checking } = useBotMessagePreviewQuery(() => message.value.key, draft)

  return {
    message,
    draft,
    checking,
    dirty: computed(() => draft.value.trim() !== message.value.text),
    problems: computed(() => (error.value ? toApiError(error.value).messages : [])),
    length: computed(() => data.value?.length),
    previewText: computed(() => data.value?.preview ?? message.value.preview),
    discard: () => (draft.value = message.value.text),
  }
}
