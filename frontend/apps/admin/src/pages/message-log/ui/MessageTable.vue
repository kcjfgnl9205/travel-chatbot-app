<script setup lang="ts">
import { RouterLink } from 'vue-router'

import { DOMAIN_LABELS, OUTCOME_LABELS, labelOf, outcomeTone } from '@/entities/analytics'
import type { Message } from '@/entities/analytics'
import { AppRouteName } from '@/shared/config/routes'
import { formatDateTime, formatNumber } from '@/shared/lib'
import { Badge, DataTable, type DataTableColumn } from '@/shared/ui'

interface Props {
  messages: Message[]
}

defineProps<Props>()

const columns: DataTableColumn[] = [
  { key: 'createdAt', label: '시각', class: 'w-40 whitespace-nowrap' },
  { key: 'utterance', label: '발화' },
  { key: 'outcome', label: '응답' },
  { key: 'domain', label: '도메인' },
  { key: 'place', label: '지역' },
  { key: 'result', label: '결과', align: 'right', class: 'whitespace-nowrap' },
]
</script>

<template>
  <DataTable :columns="columns" :rows="messages" row-key="id" caption="발화 목록">
    <template #createdAt="{ row }">
      <span class="text-slate-500 tabular-nums">{{ formatDateTime(row.createdAt) }}</span>
    </template>
    <template #utterance="{ row }">
      <RouterLink
        :to="{ name: AppRouteName.MessageDetail, params: { id: row.id } }"
        class="line-clamp-2 font-medium text-slate-900 hover:text-emerald-700 hover:underline focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
      >
        {{ row.utterance || '(멘션만 보냄)' }}
      </RouterLink>
    </template>
    <template #outcome="{ row }">
      <Badge size="sm" :variant="outcomeTone(row.outcome)">
        {{ labelOf(OUTCOME_LABELS, row.outcome) }}
      </Badge>
    </template>
    <template #domain="{ row }">{{ labelOf(DOMAIN_LABELS, row.domain) }}</template>
    <template #place="{ row }">{{ row.place ?? '—' }}</template>
    <template #result="{ row }">
      <span v-if="row.result" class="text-slate-600 tabular-nums">
        {{ formatNumber(row.result.itemCount) }}줄 · 클릭 {{ formatNumber(row.result.clicks) }}
      </span>
      <span v-else class="text-slate-400">—</span>
    </template>
  </DataTable>
</template>
