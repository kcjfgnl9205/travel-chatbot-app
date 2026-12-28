<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'

import { CountryCitySelect, useAttractionsQuery } from '@/entities/attraction'
import type { Attraction } from '@/entities/attraction'
import { useDeleteAttraction } from '@/features/attraction-delete'
import { AttractionEditModal } from '@/features/attraction-edit'
import { formatDateTime, formatNumber } from '@/shared/lib'
import {
  AsyncContent,
  Badge,
  Button,
  Card,
  DataTable,
  PaginationBar,
  useModal,
  usePaginationQuery,
  type DataTableColumn,
} from '@/shared/ui'

import AttractionThumb from './AttractionThumb.vue'

const searchId = useId()
const country = ref<string | undefined>()
const cityId = ref<number | undefined>()
const draft = ref('')
const q = ref('')

const total = ref(0)
const { page, pageSize, pageSizeOptions, totalPages, setPage, setPageSize } = usePaginationQuery({
  total,
  defaultPageSize: 20,
  pageSizeOptions: [20, 50, 100],
})

const { data, isPending, error, refetch } = useAttractionsQuery(() => ({
  country: country.value,
  cityId: cityId.value,
  q: q.value || undefined,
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
// 조건이 바뀌면 보던 쪽은 다른 결과를 가리키므로 첫 쪽으로 돌린다.
watch([country, cityId, q], () => setPage(1))

const { remove, isPending: removing } = useDeleteAttraction()
const modal = useModal()
const edit = (attraction: Attraction) => modal.open(AttractionEditModal, { attraction })

const columns: DataTableColumn[] = [
  { key: 'name', label: '관광지' },
  { key: 'city', label: '도시', class: 'whitespace-nowrap' },
  { key: 'area', label: '위치' },
  { key: 'source', label: '출처' },
  { key: 'impressions', label: '누적 노출', align: 'right' },
  { key: 'clicks', label: '누적 클릭', align: 'right' },
  { key: 'lastClickedAt', label: '마지막 클릭', class: 'whitespace-nowrap' },
  { key: 'actions', label: '관리', align: 'right', class: 'whitespace-nowrap' },
]

const summary = computed(() => `총 ${formatNumber(total.value)}곳`)
</script>

<template>
  <Card title="관광지 목록" :description="summary">
    <div class="space-y-5">
      <form class="flex flex-wrap items-end gap-3" role="search" @submit.prevent="q = draft.trim()">
        <CountryCitySelect v-model:country="country" v-model:city-id="cityId" />
        <div class="flex min-w-52 flex-1 flex-col gap-1">
          <label :for="searchId" class="text-xs font-medium text-slate-500">이름 검색</label>
          <input
            :id="searchId"
            v-model="draft"
            type="search"
            placeholder="예: 오사카성"
            class="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-700 transition-colors duration-150 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/30 focus:outline-none"
          />
        </div>
        <Button type="submit" size="sm" class="h-9">검색</Button>
      </form>

      <AsyncContent
        :loading="isPending"
        :error="error"
        :empty="data?.items.length === 0"
        empty-text="조건에 맞는 관광지가 없습니다."
        :skeleton-rows="8"
        @retry="refetch()"
      >
        <DataTable
          v-if="data"
          :columns="columns"
          :rows="data.items"
          row-key="id"
          caption="관광지 목록"
        >
          <template #name="{ row }">
            <div class="flex items-center gap-3">
              <AttractionThumb :src="row.imageUrl" />
              <div class="min-w-0">
                <p class="font-medium text-slate-900">{{ row.name }}</p>
                <p v-if="row.nameEn" class="truncate text-xs text-slate-400">{{ row.nameEn }}</p>
              </div>
            </div>
          </template>
          <template #area="{ row }">{{ row.area ?? '—' }}</template>
          <template #source="{ row }">
            <Badge size="sm" :variant="row.source === 'ai' ? 'warning' : 'neutral'">
              {{ row.source === 'ai' ? 'AI 초안' : '직접 등록' }}
            </Badge>
          </template>
          <template #impressions="{ row }">{{ formatNumber(row.impressions) }}</template>
          <template #clicks="{ row }">
            <span class="font-semibold text-slate-900">{{ formatNumber(row.clicks) }}</span>
          </template>
          <template #lastClickedAt="{ row }">
            <span class="text-slate-500">{{ formatDateTime(row.lastClickedAt) }}</span>
          </template>
          <template #actions="{ row }">
            <button
              type="button"
              class="rounded-md px-2 py-1 text-sm font-medium text-slate-600 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
              :aria-label="`${row.name} 수정`"
              @click="edit(row)"
            >
              수정
            </button>
            <button
              type="button"
              class="rounded-md px-2 py-1 text-sm font-medium text-red-600 transition-colors duration-150 hover:bg-red-50 focus-visible:ring-2 focus-visible:ring-red-500/40 focus-visible:outline-none disabled:opacity-50"
              :disabled="removing"
              :aria-label="`${row.name} 삭제`"
              @click="remove(row)"
            >
              삭제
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
