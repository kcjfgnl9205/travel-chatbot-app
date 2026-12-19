<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed, ref } from 'vue'

import { usePositionsQuery } from '@/entities/analytics'
import type { PositionsQuery } from '@/entities/analytics'
import { PeriodFilter, usePeriodStore } from '@/features/period-filter'
import { formatNumber, formatPercent } from '@/shared/lib'
import { AsyncContent, BarList, Card, DataTable, Tabs, type DataTableColumn } from '@/shared/ui'

const { query: period } = storeToRefs(usePeriodStore())

const domains = [
  { value: 'all', label: '전체' },
  { value: 'hotel', label: '호텔' },
  { value: 'flight', label: '항공권' },
]
const domain = ref('all')

const { data, isPending, error, refetch } = usePositionsQuery(
  (): PositionsQuery => ({
    ...period.value,
    domain: domain.value === 'all' ? undefined : (domain.value as PositionsQuery['domain']),
  }),
)

const bars = computed(() =>
  (data.value?.items ?? []).map((item) => ({
    label: `${item.position + 1}번째 줄`,
    value: item.ctr,
    display: formatPercent(item.ctr),
  })),
)

const columns: DataTableColumn[] = [
  { key: 'position', label: '줄', class: 'w-24' },
  { key: 'impressions', label: '노출', align: 'right' },
  { key: 'clicks', label: '클릭', align: 'right' },
  { key: 'ctr', label: 'CTR', align: 'right' },
]
</script>

<template>
  <section class="space-y-6">
    <div class="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
      <Tabs
        v-model="domain"
        :items="domains"
        size="sm"
        label="도메인"
        class="border border-slate-200/80 shadow-sm"
      />
      <PeriodFilter />
    </div>

    <AsyncContent
      :loading="isPending"
      :error="error"
      :empty="data?.items.length === 0"
      empty-text="기간 안에 노출된 카드가 없습니다."
      :skeleton-rows="6"
      @retry="refetch()"
    >
      <div v-if="data" class="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <Card
          title="줄 위치별 클릭률"
          description="카드 위쪽 줄일수록 얼마나 더 눌리나"
          class="lg:col-span-2"
        >
          <BarList :items="bars" />
        </Card>

        <Card title="상세" class="lg:col-span-3">
          <DataTable
            :columns="columns"
            :rows="data.items"
            row-key="position"
            caption="줄 위치별 노출과 클릭"
          >
            <template #position="{ row }">{{ row.position + 1 }}번째</template>
            <template #impressions="{ row }">{{ formatNumber(row.impressions) }}</template>
            <template #clicks="{ row }">{{ formatNumber(row.clicks) }}</template>
            <template #ctr="{ row }">
              <span class="font-semibold text-slate-900">{{ formatPercent(row.ctr) }}</span>
            </template>
          </DataTable>
        </Card>
      </div>
    </AsyncContent>
  </section>
</template>
