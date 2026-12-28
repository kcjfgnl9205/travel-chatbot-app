<script setup lang="ts">
import { computed } from 'vue'

import { ATTRACTION_FIELDS, STAY_FIELDS, type PlaceDetail } from '@/entities/v2-place'
import type { ResourceField } from '@/entities/v2-resource'
import { formatNumber } from '@/shared/lib'
import { Button, Card } from '@/shared/ui'

export type PlaceKind = 'stay' | 'attraction'

interface Props {
  detail: PlaceDetail
}

const props = defineProps<Props>()
const emit = defineEmits<{ edit: [kind: PlaceKind]; remove: [kind: PlaceKind] }>()

const KINDS = [
  { kind: 'stay', title: '숙소 상세', fields: STAY_FIELDS, categories: ['STAY'] },
  {
    kind: 'attraction',
    title: '관광지 상세',
    fields: ATTRACTION_FIELDS,
    categories: ['ATTRACTION', 'BEACH'],
  },
] as const

/**
 * 이 종류에 맞는 상세만 보인다 — 서버도 종류가 다르면 저장을 막는다. 종류를 바꾸기 전에
 * 넣어 둔 상세가 남아 있으면 지울 수 있게 그것도 보인다.
 */
const sections = computed(() =>
  KINDS.map((item) => ({
    ...item,
    current: props.detail[item.kind] as Record<string, unknown> | null,
    editable: (item.categories as readonly string[]).includes(props.detail.place.category),
  })).filter((item) => item.editable || item.current),
)

const MONEY = new Set(['admissionFee', 'minPrice'])

/** 입장료 0 은 무료다. */
function showMoney(field: ResourceField, value: number): string {
  return field.key === 'admissionFee' && value === 0 ? '무료' : `${formatNumber(value)}원`
}

function show(field: ResourceField, value: unknown): string {
  if (value === null || value === undefined || value === '') return '모름'
  if (typeof value === 'boolean') return value ? '예' : '아니오'
  if (MONEY.has(field.key)) return showMoney(field, Number(value))
  return field.optionLabels?.[String(value)] ?? String(value)
}

/** 사람이 적은 주소라 http(s) 일 때만 링크로 연다. */
const isLink = (value: unknown): value is string =>
  typeof value === 'string' && /^https?:\/\//i.test(value)
</script>

<template>
  <Card v-for="item in sections" :key="item.kind" :title="item.title">
    <template #actions>
      <Button v-if="item.editable" size="sm" variant="ghost" @click="emit('edit', item.kind)">
        {{ item.current ? '고치기' : '채우기' }}
      </Button>
      <Button v-if="item.current" size="sm" variant="ghost" @click="emit('remove', item.kind)">
        지우기
      </Button>
    </template>
    <dl v-if="item.current" class="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
      <div v-for="field in item.fields" :key="field.key" class="flex gap-3 text-sm">
        <dt class="w-28 shrink-0 text-slate-500">{{ field.label }}</dt>
        <dd class="min-w-0 break-words text-slate-800">
          <a
            v-if="isLink(item.current[field.key])"
            :href="String(item.current[field.key])"
            target="_blank"
            rel="noopener noreferrer"
            class="underline"
          >
            {{ item.current[field.key] }}
          </a>
          <template v-else>{{ show(field, item.current[field.key]) }}</template>
        </dd>
      </div>
    </dl>
    <p v-else class="text-sm text-slate-500">아직 없습니다.</p>
  </Card>
</template>
