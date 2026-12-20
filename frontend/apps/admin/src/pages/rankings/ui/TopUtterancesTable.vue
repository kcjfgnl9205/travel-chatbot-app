<script setup lang="ts">
import { watch } from 'vue'

import { OUTCOME_LABELS, labelOf, outcomeTone, useTopUtterancesQuery } from '@/entities/analytics'
import type { PeriodQuery } from '@/entities/analytics'
import { formatDateTime, formatNumber } from '@/shared/lib'
import { AsyncContent, Badge, DataTable, PaginationBar, type DataTableColumn } from '@/shared/ui'

import { useRankingPagination } from '../model/useRankingPagination'

interface Props {
  period: PeriodQuery
}

const props = defineProps<Props>()

const { query, bar, rankOf, syncTotal, setPage, setPageSize } = useRankingPagination(
  () => props.period,
)
const { data, isPending, error, refetch } = useTopUtterancesQuery(query)
watch(() => data.value?.pagination.total, syncTotal, { immediate: true })

const columns: DataTableColumn[] = [
  { key: 'rank', label: '#', align: 'right', class: 'w-10' },
  { key: 'utterance', label: '문장' },
  { key: 'outcome', label: '응답' },
  { key: 'count', label: '횟수', align: 'right' },
  { key: 'users', label: '사용자', align: 'right' },
  { key: 'lastAt', label: '마지막', class: 'whitespace-nowrap' },
]
</script>

<template>
  <div class="space-y-4">
    <AsyncContent
      :loading="isPending"
      :error="error"
      :empty="data?.items.length === 0"
      :skeleton-rows="8"
      @retry="refetch()"
    >
      <DataTable v-if="data" :columns="columns" :rows="data.items" caption="자주 나온 문장">
        <template #rank="{ index }">
          <span class="text-slate-400 tabular-nums">{{ rankOf(index) }}</span>
        </template>
        <template #utterance="{ row }">
          <span class="font-medium text-slate-900">{{ row.utterance || '(멘션만 보냄)' }}</span>
        </template>
        <template #outcome="{ row }">
          <Badge size="sm" :variant="outcomeTone(row.outcome)">
            {{ labelOf(OUTCOME_LABELS, row.outcome) }}
          </Badge>
        </template>
        <template #count="{ row }">
          <span class="font-semibold text-slate-900">{{ formatNumber(row.count) }}</span>
        </template>
        <template #users="{ row }">{{ formatNumber(row.users) }}</template>
        <template #lastAt="{ row }">
          <span class="text-slate-500">{{ formatDateTime(row.lastAt) }}</span>
        </template>
      </DataTable>
    </AsyncContent>
    <PaginationBar v-bind="bar" @update:page="setPage" @update:page-size="setPageSize" />
  </div>
</template>
