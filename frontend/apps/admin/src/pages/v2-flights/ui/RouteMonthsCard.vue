<script setup lang="ts">
import { computed, ref } from 'vue'

import { STALE_DAYS, daysSince, isStale, useMonthPricesQuery } from '@/entities/v2-flight'
import { ResourceFormField, type ResourceField } from '@/entities/v2-resource'
import { formatNumber } from '@/shared/lib'
import { AsyncContent, Badge, Card, DataTable, type DataTableColumn } from '@/shared/ui'

/** 달을 열두 칸까지 본다 — 배치가 모으는 가장 먼 달이 12개월 앞이다. */
const MONTHS = '12'

const CITY: ResourceField['optionsFrom'] = {
  resource: 'flight-cities',
  value: 'code',
  label: 'name',
}

/** 봇은 한국에서 떠나는 사람을 돕는다 — 출발은 국내 도시만, 도착은 국내·해외 모두. */
const DOMESTIC_CITY: ResourceField['optionsFrom'] = { ...CITY, query: { countryCode: 'KR' } }

const fields: ResourceField[] = [
  { key: 'originCity', label: '출발 도시', type: 'text', optionsFrom: DOMESTIC_CITY },
  { key: 'destCity', label: '도착 도시', type: 'text', optionsFrom: CITY },
]

const picked = ref<Record<string, string>>({})
const ready = computed(() => Boolean(picked.value.originCity && picked.value.destCity))

const query = computed(() => ({
  originCity: picked.value.originCity ?? '',
  destCity: picked.value.destCity ?? '',
  sort: 'cheap',
  pageSize: MONTHS,
}))

const { data, isPending, error, refetch } = useMonthPricesQuery(query, ready)

const columns: DataTableColumn[] = [
  { key: 'departMonth', label: '달', class: 'whitespace-nowrap' },
  { key: 'nights', label: '박', align: 'right' },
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
    title="노선별 달 가격"
    :description="`그 달 왕복 3박 1인 최저가. ${STALE_DAYS}일이 지난 값은 봇이 쓰지 않습니다.`"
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

      <p v-if="!ready" class="text-sm text-slate-500">출발 도시와 도착 도시를 고르세요.</p>

      <AsyncContent
        v-else
        :loading="isPending"
        :error="error"
        :empty="data?.items.length === 0"
        empty-text="이 노선은 모아 둔 값이 없습니다. 배치 노선에 등록돼 있는지 보세요."
        :skeleton-rows="6"
        @retry="refetch()"
      >
        <DataTable
          v-if="data"
          :columns="columns"
          :rows="data.items"
          row-key="id"
          caption="노선별 달 가격"
        >
          <template #pricePerAdult="{ row }">
            {{ formatNumber(row.pricePerAdult) }} {{ row.currency }}
          </template>
          <template #fetchedAt="{ row }">
            <span class="flex items-center justify-start gap-2">
              {{ ageText(row.fetchedAt) }}
              <Badge v-if="isStale(row, Date.now())" size="sm" variant="danger">묵음</Badge>
            </span>
          </template>
        </DataTable>
      </AsyncContent>
    </div>
  </Card>
</template>
