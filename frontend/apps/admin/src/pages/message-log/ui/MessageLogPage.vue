<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { useMessagesQuery } from '@/entities/analytics'
import type { MessagesQuery } from '@/entities/analytics'
import { PeriodFilter, usePeriodStore } from '@/features/period-filter'
import { formatNumber } from '@/shared/lib'
import { AsyncContent, Card, PaginationBar, usePaginationQuery } from '@/shared/ui'

import MessageFilters from './MessageFilters.vue'
import MessageTable from './MessageTable.vue'

const route = useRoute()
const router = useRouter()
const { query: period } = storeToRefs(usePeriodStore())

const filters = ref<Pick<MessagesQuery, 'outcome' | 'domain' | 'q'>>({})
// 인기 사용자 표에서 넘어오면 `?userId=` 로 한 사람만 본다.
const userId = computed(() =>
  typeof route.query.userId === 'string' ? route.query.userId : undefined,
)

const total = ref(0)
const { page, pageSize, pageSizeOptions, totalPages, setPage, setPageSize } = usePaginationQuery({
  total,
  defaultPageSize: 20,
  pageSizeOptions: [20, 50, 100],
})

const messages = useMessagesQuery(() => ({
  ...period.value,
  ...filters.value,
  userId: userId.value,
  page: String(page.value),
  pageSize: String(pageSize.value),
}))

// 상세에서 뒤로 오면 캐시된 응답이 그대로라 값이 '바뀌지' 않는다 — 처음 값부터 받는다.
watch(
  () => messages.data.value?.pagination.total,
  (value) => {
    if (value !== undefined) total.value = value
  },
  { immediate: true },
)

// 조건이 바뀌면 보던 쪽 번호는 다른 결과를 가리키므로 첫 쪽으로 돌린다.
watch([period, filters, userId], () => setPage(1), { deep: true })

function clearUser() {
  const query = { ...route.query }
  delete query.userId
  void router.replace({ query })
}
</script>

<template>
  <section class="space-y-6">
    <div class="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <p class="text-sm text-slate-500">언제 무슨 말을 했고 챗봇이 무엇으로 답했는지 봅니다.</p>
      <PeriodFilter />
    </div>

    <Card>
      <div class="space-y-5">
        <MessageFilters v-model="filters" />

        <div
          v-if="userId"
          class="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
        >
          <span class="min-w-0 truncate"
            >사용자 <code>{{ userId }}</code> 의 발화만 보는 중</span
          >
          <button
            type="button"
            class="ml-auto shrink-0 font-medium underline-offset-2 hover:underline"
            @click="clearUser"
          >
            해제
          </button>
        </div>

        <p class="text-sm text-slate-500" aria-live="polite">
          총 <strong class="text-slate-900">{{ formatNumber(total) }}</strong
          >건
        </p>

        <AsyncContent
          :loading="messages.isPending.value"
          :error="messages.error.value"
          :empty="messages.data.value?.items.length === 0"
          empty-text="조건에 맞는 발화가 없습니다."
          :skeleton-rows="8"
          @retry="messages.refetch()"
        >
          <MessageTable v-if="messages.data.value" :messages="messages.data.value.items" />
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
  </section>
</template>
