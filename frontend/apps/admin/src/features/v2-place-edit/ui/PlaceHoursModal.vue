<script setup lang="ts">
import { ref } from 'vue'

import { DAY_LABELS, type PlaceHour } from '@/entities/v2-place'
import { Button, Modal, useToast } from '@/shared/ui'

import { usePlaceDetailMutations } from '../api/usePlaceDetailMutations'

interface Props {
  open?: boolean
  placeId: number
  hours?: PlaceHour[]
}

const props = withDefaults(defineProps<Props>(), { open: false, hours: () => [] })
const emit = defineEmits<{ 'update:open': [value: boolean] }>()

/**
 * 요일 한 줄의 상태. 서버는 **보낸 요일만** 남기므로, 화면은 일곱 요일을 늘 들고
 * 있다가 "모름" 인 줄만 빼고 보낸다 (설계서 4장).
 *
 * - `휴무` 는 여는 시각·닫는 시각이 둘 다 비어 있는 줄이다
 * - 24시간 영업은 `00:00~24:00` 으로 적는다
 */
type DayState = { mode: 'unknown' | 'closed' | 'open'; open: string; close: string }

function initial(): DayState[] {
  return DAY_LABELS.map((_, day) => {
    const found = props.hours.find((hour) => hour.dayOfWeek === day)
    if (!found) return { mode: 'unknown', open: '', close: '' }
    if (!found.open && !found.close) return { mode: 'closed', open: '', close: '' }
    return { mode: 'open', open: found.open ?? '', close: found.close ?? '' }
  })
}

const days = ref<DayState[]>(initial())

const toast = useToast()
const { saveHours } = usePlaceDetailMutations(() => props.placeId)

async function submit() {
  const hours = days.value.flatMap((day, dayOfWeek) => {
    if (day.mode === 'unknown') return []
    if (day.mode === 'closed') return [{ dayOfWeek, open: null, close: null }]
    return [{ dayOfWeek, open: day.open || null, close: day.close || null }]
  })

  try {
    await saveHours.mutateAsync({ hours })
    toast.success('영업시간을 저장했습니다.')
    emit('update:open', false)
  } catch {
    // 실패 알림은 중앙 에러 토스트가 띄운다.
  }
}

const timeClass =
  'h-9 w-28 rounded-md border border-slate-300 px-2 text-sm transition focus:ring-2 focus:ring-emerald-500/40 focus:outline-none disabled:bg-slate-50 disabled:text-slate-400'
const modeClass =
  'h-9 rounded-md border border-slate-300 bg-white px-2 text-sm transition focus:ring-2 focus:ring-emerald-500/40 focus:outline-none'
</script>

<template>
  <Modal
    :open="open"
    title="영업시간"
    description="적지 않은 요일은 '모름' 입니다. 24시간이면 00:00~24:00 으로 적습니다."
    class="max-w-xl"
    @update:open="emit('update:open', $event)"
  >
    <form class="space-y-3" novalidate @submit.prevent="submit">
      <div v-for="(day, index) in days" :key="index" class="flex items-center gap-2">
        <span class="w-6 text-sm font-medium text-slate-700">{{ DAY_LABELS[index] }}</span>

        <label class="sr-only" :for="`day-mode-${index}`">{{ DAY_LABELS[index] }}요일 상태</label>
        <select :id="`day-mode-${index}`" v-model="day.mode" :class="modeClass">
          <option value="unknown">모름</option>
          <option value="closed">휴무</option>
          <option value="open">영업</option>
        </select>

        <label class="sr-only" :for="`day-open-${index}`"
          >{{ DAY_LABELS[index] }}요일 여는 시각</label
        >
        <input
          :id="`day-open-${index}`"
          v-model="day.open"
          type="time"
          :disabled="day.mode !== 'open'"
          :class="timeClass"
        />
        <span class="text-slate-400">~</span>
        <label class="sr-only" :for="`day-close-${index}`">
          {{ DAY_LABELS[index] }}요일 닫는 시각
        </label>
        <input
          :id="`day-close-${index}`"
          v-model="day.close"
          type="time"
          :disabled="day.mode !== 'open'"
          :class="timeClass"
        />
      </div>

      <div class="flex justify-end gap-2 pt-2">
        <Button type="button" variant="ghost" size="sm" @click="emit('update:open', false)">
          취소
        </Button>
        <Button type="submit" size="sm" :disabled="saveHours.isPending.value">
          {{ saveHours.isPending.value ? '저장 중…' : '저장' }}
        </Button>
      </div>
    </form>
  </Modal>
</template>
