<script setup lang="ts">
import { computed, ref } from 'vue'

import type { PlaceTag } from '@/entities/v2-place'
import { V2_RESOURCES, useV2ResourceListQuery } from '@/entities/v2-resource'
import { AsyncContent, Button, Modal, useToast } from '@/shared/ui'

import { usePlaceDetailMutations } from '../api/usePlaceDetailMutations'
import { toTagInputs, toTagScores } from '../lib/tagSelection'

interface Props {
  open?: boolean
  placeId: number
  tags?: PlaceTag[]
}

const props = withDefaults(defineProps<Props>(), { open: false, tags: () => [] })
const emit = defineEmits<{ 'update:open': [value: boolean] }>()

/** 새로 고른 태그의 처음 점수. 0.7~0.8 이 "잘 어울림" 이다. */
const DEFAULT_SCORE = 0.8

// 태그 목록은 기준 목록이라 길지 않다 — 한 번에 받아 종류별로 묶는다.
const { data, isPending, error, refetch } = useV2ResourceListQuery(
  () => V2_RESOURCES.tags,
  () => ({ pageSize: '200', sort: 'type' }),
)

const chosen = ref(toTagScores(props.tags))

const groups = computed(() => {
  const byType = new Map<string, { id: number; name: string }[]>()
  for (const row of data.value?.items ?? []) {
    const type = String(row.type ?? '그 밖')
    const list = byType.get(type) ?? []
    list.push({ id: Number(row.id), name: String(row.name) })
    byType.set(type, list)
  }
  return [...byType]
})

function toggle(id: number, on: boolean) {
  const next = new Map(chosen.value)
  if (on) next.set(id, next.get(id) ?? DEFAULT_SCORE)
  else next.delete(id)
  chosen.value = next
}

function setScore(id: number, raw: string) {
  const next = new Map(chosen.value)
  next.set(id, Number(raw))
  chosen.value = next
}

const toast = useToast()
const { saveTags } = usePlaceDetailMutations(() => props.placeId)

async function submit() {
  try {
    await saveTags.mutateAsync({ tags: toTagInputs(props.tags, chosen.value) })
    toast.success('태그를 저장했습니다.')
    emit('update:open', false)
  } catch {
    // 실패 알림은 중앙 에러 토스트가 띄운다.
  }
}
</script>

<template>
  <Modal
    :open="open"
    title="태그"
    description="0.9~1 가장 먼저 추천 · 0.7~0.8 잘 어울림 · 0.4~0.6 무난. 고친 태그는 AI 로 다시 생성해도 남습니다."
    class="max-h-[85vh] max-w-2xl overflow-y-auto"
    @update:open="emit('update:open', $event)"
  >
    <form class="space-y-4" novalidate @submit.prevent="submit">
      <AsyncContent :loading="isPending" :error="error" :skeleton-rows="6" @retry="refetch()">
        <div class="space-y-4">
          <section v-for="[type, items] in groups" :key="type">
            <h3 class="mb-2 text-xs font-semibold tracking-wider text-slate-400 uppercase">
              {{ type }}
            </h3>
            <ul class="grid gap-1.5 sm:grid-cols-2">
              <li v-for="item in items" :key="item.id" class="flex items-center gap-2">
                <input
                  :id="`tag-${item.id}`"
                  type="checkbox"
                  class="h-4 w-4 rounded border-slate-300 text-emerald-600 focus-visible:ring-2 focus-visible:ring-emerald-500/40"
                  :checked="chosen.has(item.id)"
                  @change="toggle(item.id, ($event.target as HTMLInputElement).checked)"
                />
                <label :for="`tag-${item.id}`" class="flex-1 truncate text-sm text-slate-700">
                  {{ item.name }}
                </label>
                <label class="sr-only" :for="`tag-score-${item.id}`">{{ item.name }} 점수</label>
                <input
                  :id="`tag-score-${item.id}`"
                  type="number"
                  step="0.1"
                  min="0.4"
                  max="1"
                  class="h-8 w-20 rounded-md border border-slate-300 px-2 text-sm transition focus:ring-2 focus:ring-emerald-500/40 focus:outline-none disabled:bg-slate-50 disabled:text-slate-400"
                  :disabled="!chosen.has(item.id)"
                  :value="chosen.get(item.id) ?? ''"
                  @change="setScore(item.id, ($event.target as HTMLInputElement).value)"
                />
              </li>
            </ul>
          </section>
        </div>
      </AsyncContent>

      <div class="flex justify-end gap-2 pt-2">
        <Button type="button" variant="ghost" size="sm" @click="emit('update:open', false)">
          취소
        </Button>
        <Button type="submit" size="sm" :disabled="saveTags.isPending.value">
          {{ saveTags.isPending.value ? '저장 중…' : '저장' }}
        </Button>
      </div>
    </form>
  </Modal>
</template>
