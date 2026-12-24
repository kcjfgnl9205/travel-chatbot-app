<script setup lang="ts">
import { computed } from 'vue'

import {
  BATCH_STATUS_LABELS,
  STALLED_HOURS,
  daysSince,
  summarizeRoutes,
  useBatchRoutesQuery,
} from '@/entities/v2-flight'
import { AppRoute } from '@/shared/config/routes'
import { formatDateTime, formatNumber } from '@/shared/lib'
import { AsyncContent, Badge, Card, DataTable, type DataTableColumn } from '@/shared/ui'

import { useCityLabel } from '../model/useCityLabel'

const { data, isPending, error, refetch } = useBatchRoutesQuery()
const cityLabel = useCityLabel()

// 화면을 열어 둔 채 날짜가 넘어가도 "며칠 전" 이 틀리지 않게, 그릴 때마다 지금을 다시 읽는다.
const summary = computed(() => summarizeRoutes(data.value ?? [], Date.now()))

const columns: DataTableColumn[] = [
  { key: 'originCity', label: '출발', class: 'whitespace-nowrap' },
  { key: 'destCity', label: '도착', class: 'whitespace-nowrap' },
  { key: 'priority', label: '우선순위', align: 'right' },
  { key: 'lastRunAt', label: '마지막 실행', class: 'whitespace-nowrap' },
  { key: 'lastStatus', label: '결과', class: 'whitespace-nowrap' },
]

const tiles = computed(() => [
  { label: '켜진 노선', value: formatNumber(summary.value.active), tone: 'neutral' as const },
  { label: '받음', value: formatNumber(summary.value.byStatus.SUCCESS), tone: 'success' as const },
  { label: '값 없음', value: formatNumber(summary.value.byStatus.EMPTY), tone: 'warning' as const },
  { label: '실패', value: formatNumber(summary.value.byStatus.FAILED), tone: 'danger' as const },
  {
    label: '안 돈 노선',
    value: formatNumber(summary.value.stalled.length),
    tone: 'danger' as const,
  },
])

const toneClass = {
  neutral: 'text-slate-900',
  success: 'text-emerald-600',
  warning: 'text-amber-600',
  danger: 'text-rose-600',
}

function runText(iso: string | null): string {
  const days = daysSince(iso, Date.now())
  if (days === null) return '한 번도 안 돎'
  return days === 0 ? '오늘' : `${days}일 전`
}
</script>

<template>
  <Card
    title="배치 현황"
    :description="`하루 한 번 도는 수집 노선. ${STALLED_HOURS}시간 넘게 안 돈 노선은 멈춘 것으로 본다.`"
  >
    <template #actions>
      <RouterLink
        :to="AppRoute.V2FlightBatchRoutes"
        class="rounded-md px-2 py-1 text-sm font-medium text-slate-600 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
      >
        노선 고치기
      </RouterLink>
    </template>

    <AsyncContent :loading="isPending" :error="error" :skeleton-rows="4" @retry="refetch()">
      <div class="space-y-5">
        <dl class="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div
            v-for="tile in tiles"
            :key="tile.label"
            class="rounded-xl border border-slate-200/70 bg-slate-50/60 px-3 py-2.5"
          >
            <dt class="text-xs text-slate-500">{{ tile.label }}</dt>
            <dd :class="['text-xl font-semibold tabular-nums', toneClass[tile.tone]]">
              {{ tile.value }}
            </dd>
          </div>
        </dl>

        <p class="text-sm text-slate-500">
          노선 {{ formatNumber(summary.total) }}개 중 {{ formatNumber(summary.inactive) }}개는 꺼져
          있습니다 · 마지막 실행
          {{ summary.lastRunAt ? formatDateTime(summary.lastRunAt) : '없음' }}
        </p>

        <div v-if="summary.stalled.length">
          <h3 class="mb-2 text-sm font-semibold text-rose-600">
            켜져 있는데 안 도는 노선 {{ formatNumber(summary.stalled.length) }}개
          </h3>
          <DataTable
            :columns="columns"
            :rows="summary.stalled"
            row-key="id"
            caption="멈춘 배치 노선"
          >
            <template #originCity="{ row }">{{ cityLabel(row.originCity) }}</template>
            <template #destCity="{ row }">{{ cityLabel(row.destCity) }}</template>
            <template #lastRunAt="{ row }">{{ runText(row.lastRunAt) }}</template>
            <template #lastStatus="{ row }">
              <Badge size="sm" :variant="row.lastStatus === 'FAILED' ? 'danger' : 'neutral'">
                {{ row.lastStatus ? (BATCH_STATUS_LABELS[row.lastStatus] ?? row.lastStatus) : '—' }}
              </Badge>
            </template>
          </DataTable>
        </div>
        <p v-else class="text-sm text-emerald-600">켜진 노선이 모두 하루 안에 돌았습니다.</p>
      </div>
    </AsyncContent>
  </Card>
</template>
