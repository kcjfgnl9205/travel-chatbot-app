<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed, ref, watch } from 'vue'

import { CountryCitySelect, useAttractionStatsQuery } from '@/entities/attraction'
import { PeriodFilter, usePeriodStore } from '@/features/period-filter'
import { formatDateTime, formatNumber, formatPercent } from '@/shared/lib'
import {
  AsyncContent,
  Card,
  DataTable,
  PaginationBar,
  usePaginationQuery,
  type DataTableColumn,
} from '@/shared/ui'

import AttractionDailyPanel from './AttractionDailyPanel.vue'

const { query: period } = storeToRefs(usePeriodStore())
const country = ref<string | undefined>()
const cityId = ref<number | undefined>()
const selectedId = ref<number | undefined>()

const total = ref(0)
const { page, pageSize, pageSizeOptions, totalPages, setPage, setPageSize } = usePaginationQuery({
  total,
  defaultPageSize: 20,
  pageSizeOptions: [20, 50, 100],
  pageKey: 'statsPage',
  sizeKey: 'statsSize',
})

const { data, isPending, error, refetch } = useAttractionStatsQuery(() => ({
  ...period.value,
  country: country.value,
  cityId: cityId.value,
  page: String(page.value),
  pageSize: String(pageSize.value),
}))

// 상세에서 뒤로 오면 캐시된 응답이 그대로라 값이 '바뀌지' 않는다 — 처음 값부터 받는다.
watch(
  () => data.value?.pagination.total,
  (value) => {
    if (value !== undefined) total.value = value
  },
  { immediate: true },
)
watch([period, country, cityId], () => setPage(1))

const columns: DataTableColumn[] = [
  { key: 'rank', label: '순위', class: 'w-14' },
  { key: 'name', label: '관광지' },
  { key: 'city', label: '도시', class: 'whitespace-nowrap' },
  { key: 'impressions', label: '노출', align: 'right' },
  { key: 'clicks', label: '클릭', align: 'right' },
  { key: 'ctr', label: 'CTR', align: 'right' },
  { key: 'lastClickedAt', label: '마지막 클릭', class: 'whitespace-nowrap' },
]

const rankOf = (index: number) => (page.value - 1) * pageSize.value + index + 1
const description = computed(
  () => `${period.value.from} ~ ${period.value.to} · 총 ${formatNumber(total.value)}곳`,
)
</script>

<template>
  <div class="space-y-6">
    <Card title="많이 눌린 곳" :description="description">
      <template #actions>
        <PeriodFilter />
      </template>

      <div class="space-y-5">
        <div class="flex flex-wrap items-end justify-between gap-3">
          <CountryCitySelect v-model:country="country" v-model:city-id="cityId" />
          <!-- 한 번 노출이 여러 번 클릭으로 이어질 수 있어 CTR 이 100% 를 넘기도 한다. -->
          <p class="text-xs text-slate-400">
            기간 통계는 API 배포일부터 쌓입니다. CTR 은 100% 를 넘을 수 있습니다.
          </p>
        </div>

        <AsyncContent
          :loading="isPending"
          :error="error"
          :empty="data?.items.length === 0"
          empty-text="이 기간에 노출·클릭된 관광지가 없습니다."
          :skeleton-rows="8"
          @retry="refetch()"
        >
          <DataTable
            v-if="data"
            :columns="columns"
            :rows="data.items"
            row-key="id"
            caption="기간 동안 많이 눌린 관광지"
          >
            <template #rank="{ index }">
              <span class="text-slate-400 tabular-nums">{{ rankOf(index) }}</span>
            </template>
            <template #name="{ row }">
              <button
                type="button"
                class="rounded text-left font-medium text-slate-900 underline-offset-2 hover:text-emerald-700 hover:underline focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
                :aria-pressed="selectedId === row.id"
                @click="selectedId = row.id"
              >
                {{ row.name }}
              </button>
              <p v-if="row.area" class="truncate text-xs text-slate-400">{{ row.area }}</p>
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

        <PaginationBar
          :page="page"
          :total-pages="totalPages"
          :page-size="pageSize"
          :page-size-options="pageSizeOptions"
          :total="total"
          @update:page="setPage"
          @update:page-size="setPageSize"
        />
      </div>
    </Card>

    <AttractionDailyPanel
      v-if="selectedId !== undefined"
      :attraction-id="selectedId"
      :period="period"
      @close="selectedId = undefined"
    />
  </div>
</template>
