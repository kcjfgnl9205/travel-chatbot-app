<script setup lang="ts">
import { computed } from 'vue'

import {
  INTENT_LABELS,
  STAGE_LABELS,
  isProblemStage,
  labelOf,
  parsedQueryOf,
  traceOf,
  type TestRun,
} from '@/entities/v2-test-run'
import { formatDateTime } from '@/shared/lib'
import { Badge, Modal } from '@/shared/ui'

import JsonBlock from './JsonBlock.vue'
import RankedTable from './RankedTable.vue'
import TracePanel from './TracePanel.vue'

interface Props {
  open?: boolean
  /** 목록이 이미 과정·원본까지 들고 있어 다시 받지 않는다. */
  run: TestRun
}

const props = withDefaults(defineProps<Props>(), { open: false })
const emit = defineEmits<{ 'update:open': [value: boolean] }>()

const trace = computed(() => traceOf(props.run))
const parsed = computed(() => parsedQueryOf(props.run))
const ranked = computed(() => trace.value?.search?.ranked ?? [])

const heading = 'mb-3 text-sm font-semibold text-slate-900'
</script>

<template>
  <Modal
    :open="open"
    :title="run.utterance"
    :description="`묶음 #${run.sessionId} · ${formatDateTime(run.createdAt)}`"
    class="max-h-[85vh] max-w-5xl overflow-y-auto"
    @update:open="emit('update:open', $event)"
  >
    <div class="space-y-8">
      <section class="space-y-3">
        <div class="flex flex-wrap items-center gap-2">
          <Badge size="sm" variant="primary">{{ labelOf(INTENT_LABELS, run.intent) }}</Badge>
          <Badge size="sm" :variant="isProblemStage(trace?.stage) ? 'warning' : 'neutral'">
            {{ labelOf(STAGE_LABELS, trace?.stage) }}
          </Badge>
          <span class="text-sm text-slate-500">
            분석 {{ run.analyzeMs ?? '—' }}ms · 검색 {{ run.searchMs ?? '—' }}ms · 전체
            {{ run.totalMs }}ms
          </span>
        </div>
        <p v-if="run.error" role="alert" class="text-sm text-rose-600">
          분석 실패: {{ run.error }}
        </p>
      </section>

      <section>
        <h3 :class="heading">과정</h3>
        <TracePanel :trace="trace" :parsed="parsed" />
      </section>

      <section v-if="ranked.length">
        <h3 :class="heading">
          점수순 후보 — 상위 {{ ranked.length }}곳, '나감' 이 카드에 들어간 곳
        </h3>
        <RankedTable :rows="ranked" />
      </section>

      <section>
        <h3 :class="heading">원본</h3>
        <div class="space-y-3">
          <JsonBlock title="parsedQuery — 분석 결과 전체" :value="run.parsedQuery" />
          <JsonBlock title="trace — 과정 전체" :value="run.trace" />
          <JsonBlock title="response — 카카오 응답 JSON" :value="run.response" />
        </div>
      </section>
    </div>
  </Modal>
</template>
