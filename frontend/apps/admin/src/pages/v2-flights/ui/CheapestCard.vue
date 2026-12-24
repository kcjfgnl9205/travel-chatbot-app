<script setup lang="ts">
import { computed, ref } from 'vue'

import { daysSince, isStale, useMonthPricesQuery } from '@/entities/v2-flight'
import { ResourceFormField, type ResourceField } from '@/entities/v2-resource'
import { formatNumber } from '@/shared/lib'
import { AsyncContent, Badge, Card, DataTable, type DataTableColumn } from '@/shared/ui'

import { useCityLabel } from '../model/useCityLabel'

/** 싼 곳 스무 군데까지. 더 보려면 월별 예상가 표로 간다. */
const LIMIT = '20'

const fields: ResourceField[] = [
  {
    key: 'originCity',
    label: '출발 도시',
    type: 'text',
    // 봇은 한국에서 떠나는 사람을 돕는다 — 출발은 국내 도시만 고른다
    optionsFrom: {
      resource: 'flight-cities',
      value: 'code',
      label: 'name',
      query: { countryCode: 'KR' },
    },
  },
  { key: 'departMonth', label: '월', type: 'month' },
]

const picked = ref<Record<string, string>>({})
const ready = computed(() => Boolean(picked.value.originCity && picked.value.departMonth))

const query = computed(() => ({
  originCity: picked.value.originCity ?? '',
  departMonth: picked.value.departMonth ?? '',
  sort: 'cheap',
  pageSize: LIMIT,
}))

const { data, isPending, error, refetch } = useMonthPricesQuery(query, ready)
const cityLabel = useCityLabel()

const columns: DataTableColumn[] = [
  { key: 'destCity', label: '도착', class: 'whitespace-nowrap' },
  { key: 'pricePerAdult', label: '1인 최저가', align: 'right' },
  { key: 'provider', label: '출처', class: 'font-mono text-xs text-slate-600' },
  { key: 'fetchedAt', label: '받은 때', class: 'whitespace-nowrap' },
]

function ageText(iso: string): string {
  const days = daysSince(iso, Date.now())
  if (days === null) return '—'
  return days === 0 ? '오늘' : `${days}일 전`
}
</script>

<template>
  <Card
    title="그 달 싼 곳"
    description="한 출발지에서 그 달에 가장 싼 도착지 차례. 봇은 아직 이 답을 카드로 만들지 않습니다 — 보기용입니다."
  >
    <div class="space-y-5">
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <ResourceFormField
          v-for="field in fields"
          :key="field.key"
          :field="field"
          :model-value="picked[field.key] ?? ''"
          @update:model-value="picked = { ...picked, [field.key]: $event }"
        />
      </div>

      <p v-if="!ready" class="text-sm text-slate-500">출발 도시와 월을 고르세요.</p>

      <AsyncContent
        v-else
        :loading="isPending"
        :error="error"
        :empty="data?.items.length === 0"
        empty-text="그 달에 모아 둔 값이 없습니다."
        :skeleton-rows="6"
        @retry="refetch()"
      >
        <DataTable
          v-if="data"
          :columns="columns"
          :rows="data.items"
          row-key="id"
          caption="그 달 싼 도착지"
        >
          <template #destCity="{ row }">{{ cityLabel(row.destCity) }}</template>
          <template #pricePerAdult="{ row }">
            {{ formatNumber(row.pricePerAdult) }} {{ row.currency }}
          </template>
          <template #fetchedAt="{ row }">
            <span class="flex items-center gap-2">
              {{ ageText(row.fetchedAt) }}
              <Badge v-if="isStale(row, Date.now())" size="sm" variant="danger">묵음</Badge>
            </span>
          </template>
        </DataTable>
      </AsyncContent>
    </div>
  </Card>
</template>
