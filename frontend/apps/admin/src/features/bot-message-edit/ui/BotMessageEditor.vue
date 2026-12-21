<script setup lang="ts">
import { computed, reactive, watch } from 'vue'

import {
  KakaoChatPreview,
  latestUpdated,
  partLabel,
  type BotMessageEntry,
} from '@/entities/bot-message'
import { formatDateTime } from '@/shared/lib'
import { Badge, Button, useModal, useToast } from '@/shared/ui'

import {
  useResetBotMessageMutation,
  useUpdateBotMessageMutation,
} from '../api/useBotMessageMutations'
import { useBotMessageDraft } from '../model/useBotMessageDraft'

import BotMessageField from './BotMessageField.vue'

interface Props {
  /** 한 번에 고치는 단위 — 문구 하나, 또는 카드의 제목 + 본문 */
  entry: BotMessageEntry
}

const props = defineProps<Props>()
const emit = defineEmits<{ dirty: [value: boolean] }>()

// 편집창은 항목마다 새로 그려지므로(key) 문구 수는 바뀌지 않는다. 내용만 응답으로 갈아 끼운다.
const drafts = reactive(
  props.entry.messages.map((initial) =>
    useBotMessageDraft(() => props.entry.messages.find((m) => m.key === initial.key) ?? initial),
  ),
)
const isCard = drafts.length > 1

const dirty = computed(() => drafts.some((d) => d.dirty))
watch(dirty, (value) => emit('dirty', value), { immediate: true })

const customized = computed(() => drafts.filter((d) => d.message.customized))
const whens = computed(() => [...new Set(drafts.map((d) => d.message.when))])
const cautions = computed(() => drafts.filter((d) => d.message.caution))
const updated = computed(() => latestUpdated(drafts.map((d) => d.message)))
const parts = computed(() => drafts.map((d) => ({ text: d.previewText, format: d.message.format })))
const checking = computed(() => drafts.some((d) => d.checking || d.problems.length > 0))

const toast = useToast()
const modal = useModal()
const { mutateAsync: updateText, isPending: saving } = useUpdateBotMessageMutation()
const { mutateAsync: resetText, isPending: resetting } = useResetBotMessageMutation()
const busy = computed(() => saving.value || resetting.value)
const canSave = computed(() => dirty.value && !busy.value && !checking.value)

// 카드는 제목·본문을 차례로 저장한다. 둘 다 미리보기 검사를 통과해야 저장 버튼이 열려
// 한쪽만 거부되는 일은 드물다. 그래도 실패하면 중앙 에러 토스트가 알리고, 저장된 쪽은 그대로 둔다.
async function save() {
  try {
    for (const d of drafts.filter((d) => d.dirty)) {
      await updateText({ key: d.message.key, text: d.draft })
    }
    toast.success(`'${props.entry.label}' 문구를 저장했습니다. 카톡에 바로 반영됩니다.`)
  } catch {
    // 실패 알림은 중앙 에러 토스트가 띄운다. 입력은 그대로 둔다.
  }
}

async function restore() {
  const ok = await modal.confirm({
    title: '기본 문구로 되돌릴까요?',
    description: '되돌리는 즉시 카톡에 기본 문구가 나갑니다.',
    confirmText: '되돌리기',
    variant: 'danger',
  })
  if (!ok) return
  try {
    for (const d of customized.value) await resetText(d.message.key)
    toast.success(`'${props.entry.label}' 문구를 기본 문구로 되돌렸습니다.`)
  } catch {
    // 실패 알림은 중앙 에러 토스트가 띄운다.
  }
}
</script>

<template>
  <section class="space-y-5" :aria-label="`${entry.label} 고치기`">
    <header class="space-y-2">
      <div class="flex flex-wrap items-center gap-2">
        <h2 class="text-lg font-semibold text-slate-900">{{ entry.label }}</h2>
        <Badge size="sm">{{ entry.group }}</Badge>
        <Badge v-if="customized.length" size="sm" variant="primary">수정됨</Badge>
      </div>
      <p v-for="when in whens" :key="when" class="text-sm text-slate-600">
        <span class="text-slate-400">언제 ·</span> {{ when }}
      </p>
      <p v-if="updated" class="text-xs text-slate-400">
        마지막 수정 {{ updated.updatedBy ?? '—' }} ({{ formatDateTime(updated.updatedAt) }})
      </p>
    </header>

    <!-- 예전에 이 문구가 문제를 일으킨 이유라 편집 전에 꼭 보이게 둔다. -->
    <div
      v-for="d in cautions"
      :key="d.message.key"
      role="note"
      class="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
    >
      <p class="font-semibold">
        ⚠️ 고칠 때 주의<template v-if="isCard"> · {{ partLabel(d.message) }}</template>
      </p>
      <p class="mt-1">{{ d.message.caution }}</p>
    </div>

    <BotMessageField
      v-for="d in drafts"
      :key="d.message.key"
      v-model="d.draft"
      :message="d.message"
      :label="isCard ? partLabel(d.message) : '문구'"
      :problems="d.problems"
      :length="d.length"
      :disabled="busy"
    />

    <div class="space-y-2">
      <h3 class="text-sm font-medium text-slate-700">미리보기</h3>
      <KakaoChatPreview :parts="parts" :pending="checking" />
      <p class="text-xs text-slate-400">
        빈칸 자리는 예시 값입니다. 실제로는 그 상황의 값이 들어갑니다.
      </p>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
      <Button
        v-if="customized.length"
        type="button"
        variant="ghost"
        size="sm"
        :disabled="busy"
        @click="restore"
      >
        기본 문구로 되돌리기
      </Button>
      <div class="ml-auto flex gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          :disabled="!dirty || busy"
          @click="drafts.forEach((d) => d.discard())"
        >
          취소
        </Button>
        <Button type="button" size="sm" :disabled="!canSave" @click="save">
          {{ saving ? '저장 중…' : '저장' }}
        </Button>
      </div>
    </div>
  </section>
</template>
