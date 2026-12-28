<script setup lang="ts">
import { PLACE_FIELDS, VERIFY_STATUS_LABELS, verifyTone, type Place } from '@/entities/v2-place'
import { formatDateTime } from '@/shared/lib'
import { Badge } from '@/shared/ui'

interface Props {
  place: Place
}

const props = defineProps<Props>()

/** 폼 칸 순서 그대로 보여 준다 — 고치는 창과 같은 차례라 눈이 헤매지 않는다. */
const rows = PLACE_FIELDS.filter((field) => field.key !== 'details')

function show(key: string): string {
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

    <img
      v-if="place.imageUrl"
      :src="place.imageUrl"
      :alt="`${place.name} 썸네일`"
      class="h-32 w-32 rounded-xl bg-slate-100 object-cover"
    />

    <dl class="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
      <div v-for="field in rows" :key="field.key" class="flex gap-3 text-sm">
        <dt class="w-28 shrink-0 text-slate-500">{{ field.label }}</dt>
        <dd class="min-w-0 break-words text-slate-800">{{ show(field.key) }}</dd>
      </div>
    </dl>

    <div v-if="place.details" class="rounded-xl border border-slate-200/70 bg-slate-50/60 p-3">
      <p class="mb-1 text-xs font-semibold text-slate-500">표시용 정보</p>
      <pre class="overflow-x-auto font-mono text-xs text-slate-700">{{
        JSON.stringify(place.details, null, 2)
      }}</pre>
    </div>
  </div>
</template>
