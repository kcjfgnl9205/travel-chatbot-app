<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import { PLACE_KIND_LABELS, usePlacesQuery, type Place } from '@/entities/place'
import { PlaceCountryModal } from '@/features/place-country-edit'
import { formatDateTime, formatNumber } from '@/shared/lib'
import {
  AsyncContent,
  Badge,
  Card,
  DataTable,
  PaginationBar,
  useModal,
  usePaginationQuery,
  type DataTableColumn,
} from '@/shared/ui'

import PlaceFilters, { type PlaceFilterValue } from './PlaceFilters.vue'

const filters = ref<PlaceFilterValue>({})

const total = ref(0)
const { page, pageSize, pageSizeOptions, totalPages, setPage, setPageSize } = usePaginationQuery({
  total,
  defaultPageSize: 20,
  pageSizeOptions: [20, 50, 100],
})

const { data, isPending, error, refetch } = usePlacesQuery(() => ({
  ...filters.value,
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
// 조건이 바뀌면 보던 쪽 번호는 다른 결과를 가리키므로 첫 쪽으로 돌린다.
watch(filters, () => setPage(1), { deep: true })

const modal = useModal()
const editCountry = (place: Place) => modal.open(PlaceCountryModal, { place })

const columns: DataTableColumn[] = [
  { key: 'name', label: '이름' },
  { key: 'country', label: '나라', class: 'whitespace-nowrap' },
  { key: 'kind', label: '종류', class: 'whitespace-nowrap' },
  { key: 'parentName', label: '상위 도시' },
  { key: 'iata', label: '공항' },
  { key: 'inDictionary', label: '도시 사전', class: 'whitespace-nowrap' },
  { key: 'attractions', label: '관광지', align: 'right' },
  { key: 'createdAt', label: '등록', class: 'whitespace-nowrap' },
  { key: 'actions', label: '관리', align: 'right', class: 'whitespace-nowrap' },
]

const description = computed(
  () =>
    `총 ${formatNumber(total.value)}곳 · 모델이 등록한 곳은 나라·이름이 틀렸을 수 있어 검수합니다.`,
)
</script>

<template>
  <Card title="도시 관리" :description="description">
    <div class="space-y-5">
      <PlaceFilters v-model="filters" />

      <AsyncContent
        :loading="isPending"
        :error="error"
        :empty="data?.items.length === 0"
        empty-text="조건에 맞는 지역이 없습니다."
        :skeleton-rows="8"
        @retry="refetch()"
      >
        <DataTable
          v-if="data"
          :columns="columns"
          :rows="data.items"
          row-key="id"
          caption="지역 목록"
        >
          <template #name="{ row }">
            <p class="font-medium text-slate-900">{{ row.name }}</p>
            <p class="text-xs text-slate-400">{{ row.slug }}</p>
          </template>
          <template #kind="{ row }">{{ PLACE_KIND_LABELS[row.kind] }}</template>
          <template #country="{ row }">
            <span :class="row.countryCode ? 'text-slate-700' : 'text-amber-600'">
              {{ row.country }}
            </span>
            <span v-if="row.countryCode" class="ml-1 text-xs text-slate-400">
              {{ row.countryCode }}
            </span>
          </template>
          <template #parentName="{ row }">{{ row.parentName ?? '—' }}</template>
          <template #iata="{ row }">{{ row.iata ?? '—' }}</template>
          <template #inDictionary="{ row }">
            <Badge size="sm" :variant="row.inDictionary ? 'neutral' : 'warning'">
              {{ row.inDictionary ? '사전' : '모델 등록' }}
            </Badge>
          </template>
          <template #attractions="{ row }">{{ formatNumber(row.attractions) }}</template>
          <template #createdAt="{ row }">
            <span class="text-slate-500">{{ formatDateTime(row.createdAt) }}</span>
          </template>
          <template #actions="{ row }">
            <!-- 나라 행은 코드가 곧 그 나라라 고치지 않는다(서버도 막는다). -->
            <button
              v-if="row.kind !== 'country'"
              type="button"
              class="rounded-md px-2 py-1 text-sm font-medium text-slate-600 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
              :aria-label="`${row.name} 나라 고치기`"
              @click="editCountry(row)"
            >
              나라 고치기
            </button>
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
</template>
