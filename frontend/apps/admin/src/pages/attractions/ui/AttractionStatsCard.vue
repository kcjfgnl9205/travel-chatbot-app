<script setup lang="ts">
import { useAttractionStatsQuery } from '@/entities/attraction'
import { formatDateTime, formatNumber, formatPercent } from '@/shared/lib'
import { AsyncContent, Card, DataTable, type DataTableColumn } from '@/shared/ui'

const { data, isPending, error, refetch } = useAttractionStatsQuery({ limit: '20' })

const columns: DataTableColumn[] = [
  { key: 'rank', label: '#', align: 'right', class: 'w-10' },
  { key: 'name', label: '관광지' },
  { key: 'impressions', label: '노출', align: 'right' },
  { key: 'clicks', label: '클릭', align: 'right' },
  { key: 'ctr', label: 'CTR', align: 'right' },
  { key: 'lastClickedAt', label: '마지막 클릭', class: 'whitespace-nowrap' },
]
</script>

<template>
  <Card title="많이 눌린 관광지" description="전체 도시 누적 · 상위 20곳">
    <AsyncContent
      :loading="isPending"
      :error="error"
      :empty="data?.items.length === 0"
      empty-text="아직 클릭 기록이 없습니다."
      :skeleton-rows="6"
      @retry="refetch()"
    >
      <DataTable
        v-if="data"
        :columns="columns"
        :rows="data.items"
        row-key="id"
        caption="많이 눌린 관광지"
      >
        <template #rank="{ index }">
          <span class="text-slate-400 tabular-nums">{{ index + 1 }}</span>
        </template>
        <template #name="{ row }">
          <p class="font-medium text-slate-900">{{ row.name }}</p>
          <p v-if="row.area" class="text-xs text-slate-400">{{ row.area }}</p>
        </template>
        <template #impressions="{ row }">{{ formatNumber(row.impressions) }}</template>
        <template #clicks="{ row }">
          <span class="font-semibold text-slate-900">{{ formatNumber(row.clicks) }}</span>
        </template>
        <template #ctr="{ row }">{{ formatPercent(row.ctr) }}</template>
        <template #lastClickedAt="{ row }">
          <span class="text-slate-500">{{ formatDateTime(row.lastClickedAt) }}</span>
        </template>
      </DataTable>
    </AsyncContent>
  </Card>
</template>
