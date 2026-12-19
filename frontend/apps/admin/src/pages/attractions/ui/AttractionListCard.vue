<script setup lang="ts">
import { computed, ref, useId } from 'vue'

import { useAttractionsQuery, type AttractionSource } from '@/entities/attraction'
import {
  AsyncContent,
  Badge,
  Button,
  Card,
  DataTable,
  Tabs,
  type DataTableColumn,
} from '@/shared/ui'

const cityInputId = useId()
// 도시는 서버 필수값이라 제출해야 요청한다 — 글자마다 요청하지 않는다.
const draft = ref('')
const city = ref('')
const source = ref('all')

const sources = [
  { value: 'all', label: '전체' },
  { value: 'ai', label: 'AI 초안만' },
]

const { data, isFetching, error, refetch } = useAttractionsQuery(() => ({
  city: city.value,
  source: source.value === 'ai' ? ('ai' as AttractionSource) : undefined,
}))

const description = computed(() =>
  data.value
    ? `${data.value.city} · ${data.value.items.length}곳, 카드 노출 순서`
    : '도시를 입력하면 카드에 나가는 순서대로 보여 줍니다.',
)

const columns: DataTableColumn[] = [
  { key: 'rank', label: '순서', align: 'right', class: 'w-14' },
  { key: 'name', label: '관광지' },
  { key: 'area', label: '위치' },
  { key: 'source', label: '출처' },
]
</script>

<template>
  <Card title="도시별 관광지" :description="description">
    <template #actions>
      <Tabs v-model="source" :items="sources" size="sm" label="출처" class="bg-slate-100" />
    </template>

    <form class="mb-5 flex flex-wrap items-end gap-2" @submit.prevent="city = draft.trim()">
      <div class="flex min-w-48 flex-1 flex-col gap-1">
        <label :for="cityInputId" class="text-xs font-medium text-slate-500">도시</label>
        <input
          :id="cityInputId"
          v-model="draft"
          type="search"
          placeholder="예: 오사카, 후쿠오카"
          class="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-700 transition-colors duration-150 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/30 focus:outline-none"
        />
      </div>
      <Button type="submit" size="sm" class="h-9">조회</Button>
    </form>

    <AsyncContent
      v-if="city"
      :loading="isFetching && !data"
      :error="error"
      :empty="data?.items.length === 0"
      empty-text="이 도시에 등록된 관광지가 없습니다."
      @retry="refetch()"
    >
      <DataTable
        v-if="data"
        :columns="columns"
        :rows="data.items"
        row-key="id"
        caption="도시별 관광지"
      >
        <template #rank="{ row }">
          <span class="text-slate-400 tabular-nums">{{ row.rank + 1 }}</span>
        </template>
        <template #name="{ row }">
          <div class="flex items-center gap-3">
            <img
              v-if="row.imageUrl"
              :src="row.imageUrl"
              alt=""
              loading="lazy"
              class="h-10 w-10 shrink-0 rounded-lg bg-slate-100 object-cover"
            />
            <span
              v-else
              class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[10px] text-slate-400"
            >
              사진 없음
            </span>
            <span class="font-medium text-slate-900">{{ row.name }}</span>
          </div>
        </template>
        <template #area="{ row }">{{ row.area ?? '—' }}</template>
        <template #source="{ row }">
          <Badge size="sm" :variant="row.source === 'ai' ? 'warning' : 'neutral'">
            {{ row.source === 'ai' ? 'AI 초안 · 검수 필요' : '직접 등록' }}
          </Badge>
        </template>
      </DataTable>
    </AsyncContent>
  </Card>
</template>
