<script setup lang="ts">
import { computed, ref } from 'vue'

import { FACILITY_STATUS_LABELS, type PlaceFacility } from '@/entities/v2-place'
import { V2_RESOURCES, useV2ResourceListQuery } from '@/entities/v2-resource'
import { AsyncContent, Button, Modal, useToast } from '@/shared/ui'

import { usePlaceDetailMutations } from '../api/usePlaceDetailMutations'

interface Props {
  open?: boolean
  placeId: number
  facilities?: PlaceFacility[]
}

const props = withDefaults(defineProps<Props>(), { open: false, facilities: () => [] })
const emit = defineEmits<{ 'update:open': [value: boolean] }>()

type Status = 'YES' | 'NO' | 'UNKNOWN'

const CHOICES: { value: Status; label: string }[] = [
  { value: 'UNKNOWN', label: FACILITY_STATUS_LABELS.UNKNOWN ?? '모름' },
  { value: 'YES', label: FACILITY_STATUS_LABELS.YES ?? '있음' },
  { value: 'NO', label: FACILITY_STATUS_LABELS.NO ?? '없음' },
]

const { data, isPending, error, refetch } = useV2ResourceListQuery(
  () => V2_RESOURCES.facilities,
  () => ({ pageSize: '200', sort: 'name' }),
)

const items = computed(() =>
  (data.value?.items ?? []).map((row) => ({ id: Number(row.id), name: String(row.name) })),
)

const chosen = ref(
  new Map<number, Status>(props.facilities.map((item) => [item.facilityId, item.status as Status])),
)

function setStatus(id: number, value: string) {
  const next = new Map(chosen.value)
  next.set(id, value as Status)
  chosen.value = next
}

const toast = useToast()
const { saveFacilities } = usePlaceDetailMutations(() => props.placeId)

async function submit() {
  // 확인된 것만 보낸다 — "모름" 은 줄을 아예 두지 않는다 (설계서 4장).
  const facilities = [...chosen.value]
    .filter(([, status]) => status !== 'UNKNOWN')
    .map(([facilityId, status]) => ({ facilityId, status }))
  try {
    await saveFacilities.mutateAsync({ facilities })
    toast.success('시설을 저장했습니다.')
    emit('update:open', false)
  } catch {
    // 실패 알림은 중앙 에러 토스트가 띄운다.
  }
}
</script>

<template>
  <Modal
    :open="open"
    title="시설"
    description="확인한 것만 있음·없음으로 둡니다. 추측은 모름으로 남겨 두세요."
    class="max-h-[85vh] max-w-lg overflow-y-auto"
    @update:open="emit('update:open', $event)"
  >
    <form class="space-y-4" novalidate @submit.prevent="submit">
      <AsyncContent :loading="isPending" :error="error" :skeleton-rows="5" @retry="refetch()">
        <ul class="divide-y divide-slate-100">
          <li v-for="item in items" :key="item.id" class="flex items-center gap-3 py-2">
            <label :for="`facility-${item.id}`" class="flex-1 truncate text-sm text-slate-700">
              {{ item.name }}
            </label>
            <select
              :id="`facility-${item.id}`"
              class="h-9 w-28 rounded-md border border-slate-300 bg-white px-2 text-sm transition focus:ring-2 focus:ring-emerald-500/40 focus:outline-none"
              :value="chosen.get(item.id) ?? 'UNKNOWN'"
              @change="setStatus(item.id, ($event.target as HTMLSelectElement).value)"
            >
              <option v-for="choice in CHOICES" :key="choice.value" :value="choice.value">
                {{ choice.label }}
              </option>
            </select>
          </li>
        </ul>
      </AsyncContent>

      <div class="flex justify-end gap-2 pt-2">
        <Button type="button" variant="ghost" size="sm" @click="emit('update:open', false)">
          취소
        </Button>
        <Button type="submit" size="sm" :disabled="saveFacilities.isPending.value">
          {{ saveFacilities.isPending.value ? '저장 중…' : '저장' }}
        </Button>
      </div>
    </form>
  </Modal>
</template>
