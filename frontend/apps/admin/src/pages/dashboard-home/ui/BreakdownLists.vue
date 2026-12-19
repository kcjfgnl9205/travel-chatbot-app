<script setup lang="ts">
import { computed } from 'vue'

import { DOMAIN_LABELS, OUTCOME_LABELS, labelOf } from '@/entities/analytics'
import type { Overview } from '@/entities/analytics'
import { formatNumber } from '@/shared/lib'
import { BarList, type BarListItem } from '@/shared/ui'

interface Props {
  overview: Overview
}

const props = defineProps<Props>()

// 0건 항목은 빼고 많은 순으로 — 무엇이 큰지가 이 카드의 요점이다.
function toItems(counts: Record<string, number>, labels: Record<string, string>): BarListItem[] {
  return Object.entries(counts)
    .filter(([, value]) => value > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([key, value]) => ({ label: labelOf(labels, key), value, display: formatNumber(value) }))
}

const sections = computed(() => [
  { title: '응답 종류', items: toItems(props.overview.messages.outcomes, OUTCOME_LABELS) },
  { title: '도메인', items: toItems(props.overview.messages.domains, DOMAIN_LABELS) },
])
</script>

<template>
  <div class="space-y-6">
    <section v-for="section in sections" :key="section.title">
      <h3 class="mb-3 text-xs font-semibold tracking-wide text-slate-400">{{ section.title }}</h3>
      <BarList v-if="section.items.length" :items="section.items" />
      <p v-else class="text-sm text-slate-400">기간 안에 발화가 없습니다.</p>
    </section>
  </div>
</template>
