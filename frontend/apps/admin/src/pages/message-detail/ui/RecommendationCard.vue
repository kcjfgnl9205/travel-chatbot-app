<script setup lang="ts">
import { computed } from 'vue'

import { DOMAIN_LABELS, labelOf } from '@/entities/analytics'
import type { MessageRecommendation } from '@/entities/analytics'
import { formatDateTime, formatNumber } from '@/shared/lib'
import { Badge, Card, DataTable, type DataTableColumn } from '@/shared/ui'

interface Props {
  recommendation: MessageRecommendation
}

const props = defineProps<Props>()

const emptyReason = computed(() => {
  const { domain, itemCount, place } = props.recommendation
  const where = place ? `${place}에서 ` : ''
  if (domain === 'attraction') return '관광지 카드는 줄별 기록을 남기지 않습니다.'
  if (itemCount === 0) return `${where}검색 결과가 0건이라 빈 카드가 나갔습니다.`
  return `카드에는 ${itemCount}줄이 나갔지만 줄 기록이 없습니다.`
})

const columns: DataTableColumn[] = [
  { key: 'position', label: '줄', align: 'right', class: 'w-12' },
  { key: 'name', label: '항목' },
  { key: 'merchant', label: '판매처' },
  { key: 'price', label: '가격', align: 'right' },
  { key: 'clicks', label: '클릭', align: 'right' },
  { key: 'lastClickedAt', label: '마지막 클릭', class: 'whitespace-nowrap' },
]
</script>

<template>
  <Card
    :title="`${labelOf(DOMAIN_LABELS, recommendation.domain)} 추천 카드`"
    :description="formatDateTime(recommendation.createdAt)"
  >
    <template #actions>
      <Badge size="sm">{{ recommendation.provider }}</Badge>
      <Badge size="sm" :variant="recommendation.cacheHit ? 'primary' : 'neutral'">
        {{ recommendation.cacheHit ? '캐시 적중' : '새로 검색' }}
      </Badge>
      <Badge v-if="recommendation.latencyMs !== null" size="sm">
        {{ formatNumber(recommendation.latencyMs, { maximumFractionDigits: 0 }) }}ms
      </Badge>
    </template>

    <!-- 줄이 비는 경우는 둘이다: 관광지 카드(서버가 줄을 남기지 않는다), 검색 결과 0건(빈 결과). -->
    <p v-if="recommendation.items.length === 0" class="text-sm text-slate-500">
      {{ emptyReason }}
    </p>
    <DataTable v-else :columns="columns" :rows="recommendation.items" caption="카드의 줄">
      <template #position="{ row }">{{ row.position + 1 }}</template>
      <template #name="{ row }">
        <!-- 서버가 준 주소라도 http(s) 만 링크로 연다(javascript: 등 차단). -->
        <a
          v-if="/^https?:\/\//.test(row.url)"
          :href="row.url"
          target="_blank"
          rel="noopener noreferrer"
          class="font-medium text-slate-900 hover:text-emerald-700 hover:underline"
        >
          {{ row.name }}<span class="sr-only"> (새 창)</span>
        </a>
        <span v-else class="font-medium text-slate-900">{{ row.name }}</span>
      </template>
      <template #merchant="{ row }">{{ row.merchant ?? '—' }}</template>
      <template #price="{ row }">
        <span class="tabular-nums">
          {{
            row.price === null ? '—' : `${formatNumber(row.price, { maximumFractionDigits: 0 })}원`
          }}
        </span>
      </template>
      <template #clicks="{ row }">
        <span class="tabular-nums" :class="row.clicks > 0 ? 'font-semibold text-emerald-700' : ''">
          {{ formatNumber(row.clicks) }}
        </span>
      </template>
      <template #lastClickedAt="{ row }">
        <span class="text-slate-500">{{ formatDateTime(row.lastClickedAt) }}</span>
      </template>
    </DataTable>
  </Card>
</template>
