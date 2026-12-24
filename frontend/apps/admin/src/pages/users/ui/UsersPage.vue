<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'

import { useUsersQuery, type AdminUser, type UserSort } from '@/entities/user'
import { AppRoute, AppRouteName } from '@/shared/config/routes'
import { formatDateTime, formatNumber } from '@/shared/lib'
import {
  AsyncContent,
  Card,
  DataTable,
  PaginationBar,
  Tabs,
  usePaginationQuery,
  type DataTableColumn,
} from '@/shared/ui'

const searchId = useId()
const draft = ref('')
const q = ref('')
const sort = ref<UserSort>('lastSeen')
const sorts: { value: UserSort; label: string }[] = [
  { value: 'lastSeen', label: '최근 대화 순' },
  { value: 'messages', label: '메시지 많은 순' },
  { value: 'firstSeen', label: '새로 온 순' },
]

const total = ref(0)
const { page, pageSize, pageSizeOptions, totalPages, setPage, setPageSize } = usePaginationQuery({
  total,
  defaultPageSize: 20,
  pageSizeOptions: [20, 50, 100],
})

const { data, isPending, error, refetch } = useUsersQuery(() => ({
  q: q.value || undefined,
  sort: sort.value,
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
watch([q, sort], () => setPage(1))

const router = useRouter()
const openUser = (user: AdminUser) =>
  router.push({ name: AppRouteName.UserDetail, params: { id: user.id } })

const columns: DataTableColumn[] = [
  { key: 'id', label: '사용자 id' },
  { key: 'messageCount', label: '메시지', align: 'right' },
  { key: 'firstSeenAt', label: '처음 대화', align: 'right', class: 'whitespace-nowrap' },
  { key: 'lastSeenAt', label: '마지막 대화', align: 'right', class: 'whitespace-nowrap' },
  { key: 'actions', label: '대화', align: 'right', class: 'whitespace-nowrap' },
]

const description = computed(() => `총 ${formatNumber(total.value)}명`)

const fieldClass =
  'h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-700 transition-colors duration-150 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/30 focus:outline-none'
</script>

<template>
  <Card title="사용자" :description="description">
    <div class="space-y-5">
      <div class="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <form
          class="flex max-w-xl flex-1 items-end gap-3"
          role="search"
          @submit.prevent="q = draft.trim()"
        >
          <div class="flex min-w-52 flex-1 flex-col gap-1">
            <label :for="searchId" class="text-xs font-medium text-slate-500">사용자 찾기</label>
            <input
              :id="searchId"
              v-model="draft"
              type="search"
              placeholder="사용자 id 앞부분 (예: 3f2a9c1e)"
              :class="fieldClass"
            />
          </div>
          <button
            type="submit"
            class="h-9 rounded-lg bg-emerald-600 px-3 text-sm font-medium text-white transition-colors duration-150 hover:bg-emerald-700 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
          >
            검색
          </button>
        </form>

        <Tabs
          :model-value="sort"
          :items="sorts"
          size="sm"
          label="정렬"
          class="shrink-0 self-start border border-slate-200 lg:self-auto"
          @update:model-value="sort = $event as UserSort"
        />
      </div>

      <AsyncContent
        :loading="isPending"
        :error="error"
        :empty="data?.items.length === 0"
        empty-text="조건에 맞는 사용자가 없습니다."
        :skeleton-rows="8"
        @retry="refetch()"
      >
        <DataTable
          v-if="data"
          :columns="columns"
          :rows="data.items"
          row-key="id"
          caption="사용자 목록 — 줄을 누르면 상세로"
          clickable-rows
          @row-click="openUser"
        >
          <template #id="{ row }">
            <span class="font-mono text-sm text-slate-900">{{ row.id }}</span>
          </template>
          <template #messageCount="{ row }">
            <span class="font-semibold text-slate-900">{{ formatNumber(row.messageCount) }}</span>
          </template>
          <template #firstSeenAt="{ row }">
            <span class="text-slate-500">{{ formatDateTime(row.firstSeenAt) }}</span>
          </template>
          <template #lastSeenAt="{ row }">{{ formatDateTime(row.lastSeenAt) }}</template>
          <template #actions="{ row }">
            <RouterLink
              :to="{ path: AppRoute.Messages, query: { userId: row.id } }"
              class="rounded-md px-2 py-1 text-sm font-medium text-slate-600 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-900"
              :aria-label="`${row.id} 대화 보기`"
            >
              대화 보기
            </RouterLink>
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
