<script setup lang="ts">
import { watch } from 'vue'

import { DOMAIN_LABELS, labelOf, useTopPlacesQuery } from '@/entities/analytics'
import type { PeriodQuery } from '@/entities/analytics'
import { formatNumber } from '@/shared/lib'
import { AsyncContent, DataTable, PaginationBar, type DataTableColumn } from '@/shared/ui'

import { useRankingPagination } from '../model/useRankingPagination'

interface Props {
  period: PeriodQuery
}

const props = defineProps<Props>()

const { query, bar, rankOf, syncTotal, setPage, setPageSize } = useRankingPagination(
  () => props.period,
)
const { data, isPending, error, refetch } = useTopPlacesQuery(query)
watch(() => data.value?.pagination.total, syncTotal, { immediate: true })

const columns: DataTableColumn[] = [
  { key: 'rank', label: '#', align: 'right', class: 'w-10' },
  { key: 'name', label: '지역' },
  { key: 'domain', label: '도메인' },
  { key: 'searches', label: '검색', align: 'right' },
  { key: 'users', label: '사용자', align: 'right' },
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
      <DataTable v-if="data" :columns="columns" :rows="data.items" caption="많이 검색한 지역">
        <template #rank="{ index }">
          <span class="text-slate-400 tabular-nums">{{ rankOf(index) }}</span>
        </template>
        <template #name="{ row }">
          <p class="font-medium text-slate-900">{{ row.name }}</p>
          <p v-if="row.name !== row.slug" class="text-xs text-slate-400">{{ row.slug }}</p>
        </template>
        <template #domain="{ row }">{{ labelOf(DOMAIN_LABELS, row.domain) }}</template>
        <template #searches="{ row }">
          <span class="font-semibold text-slate-900">{{ formatNumber(row.searches) }}</span>
        </template>
        <template #users="{ row }">{{ formatNumber(row.users) }}</template>
      </DataTable>
    </AsyncContent>
    <PaginationBar v-bind="bar" @update:page="setPage" @update:page-size="setPageSize" />
  </div>
</template>
