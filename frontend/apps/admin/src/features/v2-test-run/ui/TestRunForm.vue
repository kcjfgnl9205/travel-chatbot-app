<script setup lang="ts">
import { computed, ref, useId } from 'vue'

import { useTestSessionsQuery, type TestRun } from '@/entities/v2-test-run'
import { Button, Input, Textarea } from '@/shared/ui'

import { useRunTestMutation } from '../api/useRunTestMutation'

/** 발화 길이 상한. 서버 `MAX_UTTERANCE` 와 같다. */
const MAX_UTTERANCE = 1000

const emit = defineEmits<{ ran: [run: TestRun] }>()

const utterance = ref('')
const sessionId = ref('')
const title = ref('')
const error = ref('')

// 이어서 할 세션 후보. 최근 것부터 조금만 보여 준다.
const { data: sessions } = useTestSessionsQuery({ pageSize: 50, sort: 'recent' })

const { mutateAsync, isPending } = useRunTestMutation()
const sessionLabelId = useId()
const isNewSession = computed(() => sessionId.value === '')

async function submit() {
  const said = utterance.value.trim()
  // 공용 Textarea 는 maxlength 를 받지 않는다 — 서버와 같은 한도를 여기서 본다.
  if (!said) error.value = '무엇을 말할지 적으세요.'
  else if (said.length > MAX_UTTERANCE) error.value = `${MAX_UTTERANCE}자까지 됩니다.`
  else error.value = ''
  if (error.value) return

  try {
    const run = await mutateAsync({
      utterance: said,
      sessionId: isNewSession.value ? null : Number(sessionId.value),
      title: isNewSession.value && title.value.trim() ? title.value.trim() : null,
    })
    // 이어지는 질문("거기 근처 맛집")을 바로 시험할 수 있게 세션을 붙잡아 둔다.
    sessionId.value = String(run.sessionId)
    utterance.value = ''
    title.value = ''
    emit('ran', run)
  } catch {
    // 실패 알림은 중앙 에러 토스트가 띄운다.
  }
}
</script>

<template>
  <form class="space-y-4" novalidate @submit.prevent="submit">
    <Textarea
      v-model="utterance"
      label="발화"
      :rows="2"
      placeholder="예: 강릉 2박3일 가족끼리 갈만한 호텔 추천"
      :error="error"
    />

    <div class="grid gap-3 sm:grid-cols-2">
      <div>
        <label :for="sessionLabelId" class="mb-1.5 block text-sm font-medium text-slate-700">
          이어서 할 묶음
        </label>
        <select
          :id="sessionLabelId"
          v-model="sessionId"
          class="block h-9 w-full rounded-md border border-slate-300 bg-white px-2 text-sm text-slate-900 transition focus:ring-2 focus:ring-emerald-500/40 focus:outline-none"
        >
          <option value="">새 묶음으로 시작</option>
          <option v-for="session in sessions?.items ?? []" :key="session.id" :value="session.id">
            #{{ session.id }} {{ session.title ?? '(이름 없음)' }}
          </option>
        </select>
        <p class="mt-1 text-xs text-slate-500">
          같은 묶음의 앞 발화가 이전 대화가 됩니다 — "거기 근처 맛집" 을 시험할 수 있습니다.
        </p>
      </div>

      <Input
        v-if="isNewSession"
        v-model="title"
        label="새 묶음 이름"
        size="sm"
        placeholder="비우면 발화가 이름이 됩니다"
      />
    </div>

    <div class="flex justify-end">
      <Button type="submit" size="sm" :disabled="isPending">
        {{ isPending ? '돌리는 중…' : '보내 보기' }}
      </Button>
    </div>
  </form>
</template>
