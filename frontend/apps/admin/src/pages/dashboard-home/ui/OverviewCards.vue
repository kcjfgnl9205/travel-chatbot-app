<script setup lang="ts">
import { computed } from 'vue'

import type { Overview } from '@/entities/analytics'
import { formatNumber, formatPercent } from '@/shared/lib'

interface Props {
  overview?: Overview
  loading?: boolean
}

const props = withDefaults(defineProps<Props>(), { overview: undefined, loading: false })

function toCards(o: Overview) {
  const latency = o.results.avgLatencyMs
  return [
    {
      label: '발화 수',
      value: formatNumber(o.messages.total),
      hint: `사용자 ${formatNumber(o.messages.users)}명 · 신규 ${formatNumber(o.messages.newUsers)}명`,
    },
    {
      label: '추천 카드',
      value: formatNumber(o.results.recommendations),
      hint: `빈 결과 ${formatPercent(o.results.emptyRate)}`,
    },
    {
      label: '클릭률 (CTR)',
      value: formatPercent(o.clicks.ctr),
      hint: `클릭 ${formatNumber(o.clicks.clicks)} / 노출 ${formatNumber(o.clicks.impressions)}`,
    },
    {
      label: '평균 응답 시간',
      value: latency === null ? '—' : `${formatNumber(latency, { maximumFractionDigits: 0 })}ms`,
      hint: `캐시 적중 ${formatPercent(o.results.cacheHitRate)}`,
    },
  ]
}

// 불러오는 동안에도 카드 자리와 제목은 그대로 두어 화면이 출렁이지 않게 한다.
const PLACEHOLDER = ['발화 수', '추천 카드', '클릭률 (CTR)', '평균 응답 시간'].map((label) => ({
  label,
  value: '—',
  hint: '',
}))

const cards = computed(() => (props.overview ? toCards(props.overview) : PLACEHOLDER))
</script>

<template>
  <ul class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
    <li
      v-for="card in cards"
      :key="card.label"
      class="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm"
    >
      <p class="text-sm font-medium text-slate-500">{{ card.label }}</p>
      <div v-if="loading" class="mt-3 space-y-2" aria-hidden="true">
        <div class="h-8 w-24 animate-pulse rounded-lg bg-slate-100" />
        <div class="h-4 w-36 animate-pulse rounded bg-slate-100" />
      </div>
      <template v-else>
        <p class="mt-2 text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
          {{ card.value }}
        </p>
        <p class="mt-1 text-xs text-slate-500">{{ card.hint }}</p>
      </template>
    </li>
  </ul>
</template>
