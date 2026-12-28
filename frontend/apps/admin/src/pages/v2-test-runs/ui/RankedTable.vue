<script setup lang="ts">
import type { RankedTrace } from '@/entities/v2-test-run'
import { Badge, DataTable, type DataTableColumn } from '@/shared/ui'

interface Props {
  rows: RankedTrace[]
}

defineProps<Props>()

const columns: DataTableColumn[] = [
  { key: 'picked', label: '카드', class: 'whitespace-nowrap' },
  { key: 'name', label: '장소' },
  { key: 'score', label: '점수', align: 'right' },
  { key: 'similarity', label: '유사도', align: 'right' },
  { key: 'tagScore', label: '태그', align: 'right' },
  { key: 'popularity', label: '인기', align: 'right' },
  { key: 'meters', label: '거리', align: 'right', class: 'whitespace-nowrap' },
  { key: 'matchedTags', label: '맞은 태그' },
]

/** 점수는 자리가 흔들리면 비교가 안 된다 — 세 자리로 고정한다. */
const score = (value: number) => value.toFixed(3)
const tagNames = (matched: Record<string, number>) => Object.keys(matched)
</script>

<template>
  <DataTable :columns="columns" :rows="rows" row-key="id" caption="점수순 후보">
    <template #picked="{ row }">
      <Badge v-if="row.picked" size="sm" variant="primary">나감</Badge>
      <span v-else class="text-slate-300">—</span>
    </template>
    <template #name="{ row }">
      <p class="font-medium text-slate-900">
        {{ row.name }}
        <span v-if="row.auto" class="ml-1 text-xs font-normal text-amber-600">검수 전</span>
      </p>
      <p class="text-xs text-slate-400">
        #{{ row.id }} · {{ row.category }}
        <span v-if="row.unconfirmed.length" class="text-amber-600">
          · 확인 필요: {{ row.unconfirmed.join(', ') }}
        </span>
      </p>
    </template>
    <template #score="{ row }">
      <span class="font-mono text-xs">{{ score(row.score) }}</span>
    </template>
    <template #similarity="{ row }">
      <span class="font-mono text-xs">{{ score(row.similarity) }}</span>
    </template>
    <template #tagScore="{ row }">
      <span class="font-mono text-xs">{{ score(row.tagScore) }}</span>
    </template>
    <template #popularity="{ row }">
      <span class="font-mono text-xs">{{ score(row.popularity) }}</span>
    </template>
    <template #meters="{ row }">
      {{ row.meters === null ? '—' : `${row.meters}m` }}
    </template>
    <template #matchedTags="{ row }">
      <span v-if="!tagNames(row.matchedTags).length" class="text-slate-300">—</span>
      <span v-else class="flex flex-wrap gap-1">
        <Badge v-for="tag in tagNames(row.matchedTags)" :key="tag" size="sm">{{ tag }}</Badge>
      </span>
    </template>
  </DataTable>
</template>
