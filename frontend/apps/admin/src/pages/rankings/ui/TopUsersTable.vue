<script setup lang="ts">
import { watch } from 'vue'
import { RouterLink } from 'vue-router'

import { useTopUsersQuery } from '@/entities/analytics'
import type { PeriodQuery } from '@/entities/analytics'
import { AppRoute } from '@/shared/config/routes'
import { formatDateTime, formatNumber } from '@/shared/lib'
import { AsyncContent, DataTable, PaginationBar, type DataTableColumn } from '@/shared/ui'

import { useRankingPagination } from '../model/useRankingPagination'

interface Props {
  period: PeriodQuery
}

const props = defineProps<Props>()

const { query, bar, rankOf, syncTotal, setPage, setPageSize } = useRankingPagination(
  () => props.period,
)
const { data, isPending, error, refetch } = useTopUsersQuery(query)
watch(() => data.value?.pagination.total, syncTotal, { immediate: true })

function shortKey(value: string): string {
  return value.length > 12 ? `${value.slice(0, 12)}…` : value
}

const columns: DataTableColumn[] = [
  { key: 'rank', label: '#', align: 'right', class: 'w-10' },
  { key: 'id', label: '사용자' },
  { key: 'messages', label: '발화', align: 'right' },
  { key: 'firstSeenAt', label: '처음 본 날', class: 'whitespace-nowrap' },
  { key: 'lastAt', label: '마지막 발화', class: 'whitespace-nowrap' },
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
      <DataTable
        v-if="data"
        :columns="columns"
        :rows="data.items"
        row-key="id"
        caption="많이 말한 사용자"
      >
        <template #rank="{ index }">
          <span class="text-slate-400 tabular-nums">{{ rankOf(index) }}</span>
        </template>
        <template #id="{ row }">
          <!-- 카카오 키는 길고 의미가 없어 앞부분만 보여 주고, 눌러서 그 사람의 대화로 간다. -->
          <RouterLink
            :to="{ path: AppRoute.Messages, query: { userId: row.id } }"
            class="font-mono text-xs font-medium text-emerald-700 hover:underline"
            :title="row.userKey ?? row.id"
          >
            {{ shortKey(row.userKey ?? row.id) }}
          </RouterLink>
        </template>
        <template #messages="{ row }">
          <span class="font-semibold text-slate-900">{{ formatNumber(row.messages) }}</span>
        </template>
        <template #firstSeenAt="{ row }">
          <span class="text-slate-500">{{ formatDateTime(row.firstSeenAt) }}</span>
        </template>
        <template #lastAt="{ row }">
          <span class="text-slate-500">{{ formatDateTime(row.lastAt) }}</span>
        </template>
      </DataTable>
    </AsyncContent>
    <PaginationBar v-bind="bar" @update:page="setPage" @update:page-size="setPageSize" />
  </div>
</template>
