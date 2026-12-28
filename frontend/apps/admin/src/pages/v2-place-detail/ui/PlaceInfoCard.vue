<script setup lang="ts">
import { computed } from 'vue'

import {
  PLACE_FIELDS,
  VERIFY_STATUS_LABELS,
  splitDetails,
  verifyTone,
  type Place,
} from '@/entities/v2-place'
import { formatDateTime } from '@/shared/lib'
import { Badge } from '@/shared/ui'

interface Props {
  place: Place
}

const props = defineProps<Props>()

/** 표시용 정보는 칸으로 풀어서, 썸네일은 따로 카드에서 보여 준다. */
const HIDDEN = new Set(['details', 'imageUrl', 'imageSource'])

/** 폼 칸 순서 그대로 보여 준다 — 고치는 창과 같은 차례라 눈이 헤매지 않는다. */
const rows = PLACE_FIELDS.filter((field) => !HIDDEN.has(field.key))

const details = computed(() => splitDetails(props.place.details))
const detailRows = computed(() => [
  { label: '세부 지역', text: details.value.area },
  { label: '브레이크타임', text: details.value.breakTime },
  { label: '대표 메뉴', text: details.value.menu.join(' · ') },
])

/** 코드·id 대신 보여 줄 이름. 없으면 값 그대로 보여 준다. */
const names = computed<Record<string, string | null | undefined>>(() => ({
  category: props.place.categoryName,
  regionId: props.place.regionName,
  verifyStatus: VERIFY_STATUS_LABELS[props.place.verifyStatus],
}))

function show(key: string): string {
  const name = names.value[key]
  if (name) return name
  const value = (props.place as unknown as Record<string, unknown>)[key]
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return value ? '예' : '아니오'
  return String(value)
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center gap-2">
      <Badge size="sm" :variant="verifyTone(place.verifyStatus)">
        {{ VERIFY_STATUS_LABELS[place.verifyStatus] ?? place.verifyStatus }}
      </Badge>
      <Badge size="sm" :variant="place.isActive ? 'neutral' : 'danger'">
        {{ place.isActive ? '추천에 쓴다' : '추천에서 뺐다' }}
      </Badge>
      <span class="text-sm text-slate-500">
        등록 {{ formatDateTime(place.createdAt) }} · 수정 {{ formatDateTime(place.updatedAt) }}
      </span>
    </div>

    <dl class="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
      <div v-for="field in rows" :key="field.key" class="flex gap-3 text-sm">
        <dt class="w-28 shrink-0 text-slate-500">{{ field.label }}</dt>
        <dd class="min-w-0 break-words text-slate-800">{{ show(field.key) }}</dd>
      </div>
      <div v-for="row in detailRows" :key="row.label" class="flex gap-3 text-sm">
        <dt class="w-28 shrink-0 text-slate-500">{{ row.label }}</dt>
        <dd class="min-w-0 break-words text-slate-800">{{ row.text || '—' }}</dd>
      </div>
    </dl>

    <div
      v-if="Object.keys(details.rest).length"
      class="rounded-xl border border-slate-200/70 bg-slate-50/60 p-3"
    >
      <p class="mb-1 text-xs font-semibold text-slate-500">그 밖의 표시용 정보</p>
      <pre class="overflow-x-auto font-mono text-xs text-slate-700">{{
        JSON.stringify(details.rest, null, 2)
      }}</pre>
    </div>
  </div>
</template>
