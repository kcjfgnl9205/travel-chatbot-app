<script setup lang="ts">
import { watch } from 'vue'

import { DOMAIN_LABELS, labelOf, useTopItemsQuery } from '@/entities/analytics'
import type { PeriodQuery } from '@/entities/analytics'
import { formatDateTime, formatNumber, formatPercent } from '@/shared/lib'
import { AsyncContent, DataTable, PaginationBar, type DataTableColumn } from '@/shared/ui'

import { useRankingPagination } from '../model/useRankingPagination'

interface Props {
  period: PeriodQuery
}

const props = defineProps<Props>()

const { query, bar, rankOf, syncTotal, setPage, setPageSize } = useRankingPagination(
  () => props.period,
)
const { data, isPending, error, refetch } = useTopItemsQuery(query)
watch(() => data.value?.pagination.total, syncTotal, { immediate: true })

const columns: DataTableColumn[] = [
  { key: 'rank', label: '#', align: 'right', class: 'w-10' },
  { key: 'name', label: '항목' },
  { key: 'domain', label: '도메인' },
  { key: 'place', label: '지역' },
  { key: 'impressions', label: '노출', align: 'right' },
  { key: 'clicks', label: '클릭', align: 'right' },
  { key: 'ctr', label: 'CTR', align: 'right' },
  { key: 'avgPosition', label: '평균 줄', align: 'right' },
  { key: 'lastClickedAt', label: '마지막 클릭', class: 'whitespace-nowrap' },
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
      <DataTable v-if="data" :columns="columns" :rows="data.items" caption="많이 눌린 항목">
        <template #rank="{ index }">
          <span class="text-slate-400 tabular-nums">{{ rankOf(index) }}</span>
        </template>
        <template #name="{ row }">
          <p class="font-medium text-slate-900">{{ row.name }}</p>
          <p v-if="row.merchant" class="text-xs text-slate-400">{{ row.merchant }}</p>
        </template>
        <template #domain="{ row }">{{ labelOf(DOMAIN_LABELS, row.domain) }}</template>
        <template #place="{ row }">{{ row.place ?? '—' }}</template>
        <template #impressions="{ row }">{{ formatNumber(row.impressions) }}</template>
        <template #clicks="{ row }">
          <span class="font-semibold text-slate-900">{{ formatNumber(row.clicks) }}</span>
        </template>
        <template #ctr="{ row }">{{ formatPercent(row.ctr) }}</template>
        <template #avgPosition="{ row }">{{ formatNumber(row.avgPosition + 1) }}</template>
        <template #lastClickedAt="{ row }">
          <span class="text-slate-500">{{ formatDateTime(row.lastClickedAt) }}</span>
        </template>
      </DataTable>
    </AsyncContent>
    <PaginationBar v-bind="bar" @update:page="setPage" @update:page-size="setPageSize" />
  </div>
</template>
