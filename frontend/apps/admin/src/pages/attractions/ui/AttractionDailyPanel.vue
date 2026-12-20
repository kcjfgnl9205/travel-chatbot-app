<script setup lang="ts">
import { computed } from 'vue'

import { useAttractionDailyQuery } from '@/entities/attraction'
import { formatNumber, formatPercent } from '@/shared/lib'
import { AsyncContent, BarList, Card, type BarListItem } from '@/shared/ui'

interface Props {
  attractionId: number
  period: { from: string; to: string }
}

const props = defineProps<Props>()
const emit = defineEmits<{ close: [] }>()

const { data, isPending, error, refetch } = useAttractionDailyQuery(
  () => props.attractionId,
  () => props.period,
)

const totals = computed(() => {
  const value = data.value?.totals
  if (!value) return []
  return [
    { label: '노출', value: formatNumber(value.impressions) },
    { label: '클릭', value: formatNumber(value.clicks) },
    { label: 'CTR', value: formatPercent(value.ctr) },
  ]
})

// 막대 길이는 클릭 수 — 노출은 대개 훨씬 커서 같은 막대에 그리면 클릭 차이가 안 보인다.
const days = computed<BarListItem[]>(() =>
  (data.value?.days ?? []).map((day) => ({
    label: day.day.slice(5),
    value: day.clicks,
    display: `클릭 ${formatNumber(day.clicks)} · 노출 ${formatNumber(day.impressions)}`,
  })),
)
</script>

<template>
  <Card
    :title="data ? `${data.name} · 날짜별` : '날짜별 노출·클릭'"
    :description="data ? `${data.city} · ${data.from} ~ ${data.to}` : undefined"
  >
    <template #actions>
      <button
        type="button"
        class="rounded-md px-2 py-1 text-sm text-slate-500 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
        @click="emit('close')"
      >
        닫기
      </button>
    </template>

    <AsyncContent :loading="isPending" :error="error" :skeleton-rows="5" @retry="refetch()">
      <dl class="mb-5 grid grid-cols-3 gap-3">
        <div v-for="item in totals" :key="item.label" class="rounded-xl bg-slate-50 px-3 py-2.5">
          <dt class="text-xs text-slate-500">{{ item.label }}</dt>
          <dd class="mt-0.5 text-lg font-semibold text-slate-900 tabular-nums">{{ item.value }}</dd>
        </div>
      </dl>
      <BarList :items="days" />
    </AsyncContent>
  </Card>
</template>
