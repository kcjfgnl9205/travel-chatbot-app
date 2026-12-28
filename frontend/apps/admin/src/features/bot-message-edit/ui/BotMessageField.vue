<script setup lang="ts">
import { computed, nextTick, useId, useTemplateRef } from 'vue'

import { formatRequired, type BotMessage } from '@/entities/bot-message'
import { cn } from '@/shared/lib'
import { Tooltip } from '@/shared/ui'

import { insertAt } from '../lib/insertAt'

interface Props {
  modelValue: string
  message: BotMessage
  /** 입력칸 이름 — 문구 하나면 '문구', 카드면 '제목'·'본문' */
  label?: string
  /** 서버 검사에 걸린 이유들 */
  problems?: string[]
  /** 예시 값으로 채운 글자 수. 아직 모르면 undefined */
  length?: number
  disabled?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  label: '문구',
  problems: () => [],
  length: undefined,
  disabled: false,
})
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const required = computed(() => formatRequired(props.message.required))
const overLimit = computed(() => (props.length ?? 0) > props.message.maxLength)

const fieldId = useId()
const textarea = useTemplateRef<HTMLTextAreaElement>('textarea')
const token = (name: string) => `{${name}}`

// 빈칸 이름을 손으로 치면 오타가 나므로 버튼으로만 넣게 한다.
async function insertPlaceholder(name: string) {
  const el = textarea.value
  if (!el) return
  const next = insertAt(props.modelValue, token(name), {
    start: el.selectionStart,
    end: el.selectionEnd,
  })
  emit('update:modelValue', next.text)
  await nextTick()
  el.focus()
  el.setSelectionRange(next.caret, next.caret)
}
</script>

<template>
  <div class="space-y-2">
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <label :for="fieldId" class="text-sm font-medium text-slate-700">{{ label }}</label>
      <span class="text-xs text-slate-400">{{ message.format }} 자리</span>
    </div>

    <div v-if="message.placeholders.length" class="flex flex-wrap items-center gap-2">
      <span class="text-xs text-slate-500">빈칸 넣기</span>
      <Tooltip v-for="p in message.placeholders" :key="p.name" :text="p.description">
        <button
          type="button"
          class="rounded-full border border-slate-300 bg-white px-2.5 py-0.5 font-mono text-xs text-slate-700 transition-colors duration-150 hover:border-emerald-400 hover:bg-emerald-50 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
          :aria-label="`${token(p.name)} 넣기 — ${p.description}`"
          :disabled="disabled"
          @click="insertPlaceholder(p.name)"
        >
          {{ token(p.name) }}
        </button>
      </Tooltip>
    </div>
    <p v-if="required" class="text-xs text-slate-500">필수: {{ required }}</p>

    <textarea
      :id="fieldId"
      ref="textarea"
      :value="modelValue"
      :rows="message.maxLength > 100 ? 5 : 2"
      :disabled="disabled"
      :aria-invalid="problems.length ? true : undefined"
      :aria-describedby="
        problems.length ? `${fieldId}-count ${fieldId}-problems` : `${fieldId}-count`
      "
      :class="
        cn(
          'block w-full rounded-md border bg-white px-3 py-2 text-sm text-slate-900 transition focus:ring-2 focus:outline-none disabled:opacity-50',
          problems.length
            ? 'border-red-500 focus:ring-red-500/40'
            : 'border-slate-300 focus:ring-emerald-500/40',
        )
      "
      @input="emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)"
    />
    <p
      :id="`${fieldId}-count`"
      :class="['text-right text-xs tabular-nums', overLimit ? 'text-red-600' : 'text-slate-500']"
    >
      {{ length ?? '—' }} / {{ message.maxLength }}자
    </p>
    <ul
      v-if="problems.length"
      :id="`${fieldId}-problems`"
      role="alert"
      class="list-inside list-disc space-y-0.5 text-sm text-red-600"
    >
      <li v-for="problem in problems" :key="problem">{{ problem }}</li>
    </ul>
  </div>
</template>
