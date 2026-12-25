<script setup lang="ts">
import { ref, useId } from 'vue'

import type { TestRun } from '@/entities/v2-test-run'

import { useRunTestMutation } from '../api/useRunTestMutation'

/** 발화 길이 상한. 서버 `MAX_UTTERANCE` 와 같다. */
const MAX_UTTERANCE = 1000

interface Props {
  /** 이어서 말할 채팅방(세션). 없으면 보낼 때 새로 생긴다. */
  sessionId?: number | null
}

const props = withDefaults(defineProps<Props>(), { sessionId: null })

const emit = defineEmits<{
  /** 보내자마자 — 답이 오기 전에 내 말풍선을 먼저 그린다. */
  sending: [utterance: string]
  ran: [run: TestRun]
  failed: []
}>()

const utterance = ref('')
const error = ref('')
const inputId = useId()
const errorId = useId()

const { mutateAsync, isPending } = useRunTestMutation()

/** 입력창에서 보낸다. 실패하면 친 말을 잃지 않게 돌려놓는다. */
async function submit() {
  const typed = utterance.value
  if (!typed.trim() || isPending.value) return
  if (typed.trim().length > MAX_UTTERANCE) {
    error.value = `${MAX_UTTERANCE}자까지 됩니다.`
    return
  }
  // 카톡처럼 보내는 순간 입력창을 비운다.
  utterance.value = ''
  if (!(await send(typed))) utterance.value = typed
}

/** 보낸다. 채팅방의 단추를 눌렀을 때는 화면이 바로 부른다 — 치던 말은 건드리지 않는다. */
async function send(text: string): Promise<boolean> {
  const said = text.trim()
  if (!said || isPending.value || said.length > MAX_UTTERANCE) return false
  error.value = ''
  emit('sending', said)
  try {
    emit('ran', await mutateAsync({ utterance: said, sessionId: props.sessionId, title: null }))
    return true
  } catch {
    // 실패 알림은 중앙 에러 토스트가 띄운다.
    emit('failed')
    return false
  }
}

defineExpose({ send })

function onEnter(event: KeyboardEvent) {
  // 한글 조합 중 Enter 는 글자를 확정하는 키다 — 여기서 보내면 마지막 글자가 한 번 더 남는다.
  if (event.shiftKey || event.isComposing) return
  event.preventDefault()
  void submit()
}
</script>

<template>
  <form novalidate @submit.prevent="submit">
    <div class="flex items-end gap-2">
      <label :for="inputId" class="sr-only">보낼 말</label>
      <textarea
        :id="inputId"
        v-model="utterance"
        rows="1"
        placeholder="메시지 입력 (Shift+Enter 줄바꿈)"
        :aria-invalid="error ? true : undefined"
        :aria-describedby="error ? errorId : undefined"
        class="block max-h-32 min-h-9 flex-1 resize-none rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:ring-2 focus:ring-emerald-500/40 focus:outline-none"
        @keydown.enter="onEnter"
      />
      <button
        type="submit"
        :disabled="isPending || !utterance.trim()"
        class="h-9 shrink-0 rounded-md bg-[#fee500] px-4 text-sm font-medium text-slate-900 transition-opacity duration-150 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none disabled:opacity-50"
      >
        전송
      </button>
    </div>
    <p v-if="error" :id="errorId" role="alert" class="px-1 pt-1 text-xs text-rose-600">
      {{ error }}
    </p>
  </form>
</template>
