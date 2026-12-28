<script setup lang="ts">
import { computed, ref } from 'vue'

import type { DailyRow } from '@/entities/analytics'
import { formatNumber } from '@/shared/lib'
import { Tabs } from '@/shared/ui'

interface Props {
  days: DailyRow[]
}

const props = defineProps<Props>()

type Metric = 'messages' | 'users' | 'clicks' | 'notUnderstood'

const metrics: { value: Metric; label: string }[] = [
  { value: 'messages', label: '발화' },
  { value: 'users', label: '사용자' },
  { value: 'clicks', label: '클릭' },
  { value: 'notUnderstood', label: '이해 못 함' },
]

const metric = ref<Metric>('messages')
const metricLabel = computed(() => metrics.find((m) => m.value === metric.value)?.label ?? '')

const peak = computed(() => Math.max(0, ...props.days.map((day) => day[metric.value])))

function barHeight(value: number): string {
  return peak.value > 0 ? `${Math.max(2, (value / peak.value) * 100)}%` : '2%'
}

// 막대가 많으면 날짜 글자가 겹친다 — 대략 7개만 남긴다.
const labelEvery = computed(() => Math.max(1, Math.ceil(props.days.length / 7)))
</script>

<template>
  <div class="space-y-5">
    <Tabs
      :model-value="metric"
      :items="metrics"
      size="sm"
      label="추이 지표"
      class="bg-slate-100"
      @update:model-value="metric = $event as Metric"
    />

    <!-- 막대는 눈으로 보는 용도라 숨기고, 같은 값을 표로 스크린리더에 준다. -->
    <div class="flex h-56 items-end gap-1 sm:gap-1.5" aria-hidden="true">
      <div
        v-for="(day, index) in days"
        :key="day.day"
        class="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2"
      >
        <div class="relative flex w-full flex-1 items-end">
          <div
            class="w-full rounded-t-md bg-emerald-500/80 transition-colors duration-150 group-hover:bg-emerald-600"
            :style="{ height: barHeight(day[metric]) }"
            :title="`${day.day} · ${metricLabel} ${formatNumber(day[metric])}`"
          />
        </div>
        <span class="h-4 text-[11px] text-slate-400 tabular-nums">
          {{ index % labelEvery === 0 ? day.day.slice(5) : '' }}
        </span>
      </div>
    </div>

    <table class="sr-only">
      <caption>
        일별
        {{
          metricLabel
        }}
      </caption>
      <thead>
        <tr>
          <th scope="col">날짜</th>
          <th scope="col">{{ metricLabel }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="day in days" :key="day.day">
          <td>{{ day.day }}</td>
          <td>{{ day[metric] }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
