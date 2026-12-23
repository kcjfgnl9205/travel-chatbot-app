<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'

import {
  INTENT_LABELS,
  STAGE_LABELS,
  isProblemStage,
  labelOf,
  parsedQueryOf,
  traceOf,
  useTestRunQuery,
} from '@/entities/v2-test-run'
import { formatDateTime } from '@/shared/lib'
import { AsyncContent, Badge, Card } from '@/shared/ui'

import JsonBlock from './JsonBlock.vue'
import RankedTable from './RankedTable.vue'
import TracePanel from './TracePanel.vue'

const route = useRoute()
const id = computed(() => String(route.params.id))

const { data: run, isPending, error, refetch } = useTestRunQuery(id)

const trace = computed(() => (run.value ? traceOf(run.value) : null))
const parsed = computed(() => (run.value ? parsedQueryOf(run.value) : null))
const ranked = computed(() => trace.value?.search?.ranked ?? [])
</script>

<template>
  <AsyncContent :loading="isPending" :error="error" :skeleton-rows="10" @retry="refetch()">
    <div v-if="run" class="space-y-5">
      <Card
        :title="run.utterance"
        :description="`묶음 #${run.sessionId} · ${formatDateTime(run.createdAt)}`"
      >
        <div class="space-y-4">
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

          <div class="rounded-xl border border-slate-200/70 bg-slate-50/60 p-4">
            <p class="mb-1 text-xs font-semibold text-slate-500">봇이 한 말</p>
            <p class="text-sm whitespace-pre-line text-slate-800">{{ run.replyText }}</p>
          </div>
        </div>
      </Card>

      <Card title="과정" description="어떻게 분석하고 어떤 조건으로 후보를 찾았는지.">
        <TracePanel :trace="trace" :parsed="parsed" />
      </Card>

      <Card
        v-if="ranked.length"
        title="점수순 후보"
        :description="`상위 ${ranked.length}곳. '나감' 이 카드에 들어간 곳입니다.`"
      >
        <RankedTable :rows="ranked" />
      </Card>

      <Card title="원본" description="분석 결과와 카카오 사용자가 받는 응답 그대로.">
        <div class="space-y-3">
          <JsonBlock title="parsedQuery — 분석 결과 전체" :value="run.parsedQuery" />
          <JsonBlock title="trace — 과정 전체" :value="run.trace" />
          <JsonBlock title="response — 카카오 응답 JSON" :value="run.response" />
        </div>
      </Card>
    </div>
  </AsyncContent>
</template>
