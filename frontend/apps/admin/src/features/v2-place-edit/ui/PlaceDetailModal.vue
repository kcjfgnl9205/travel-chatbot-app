<script setup lang="ts">
import { computed, ref } from 'vue'

import {
  ATTRACTION_FIELDS,
  STAY_FIELDS,
  type AttractionDetail,
  type StayDetail,
} from '@/entities/v2-place'
import {
  ResourceFormField,
  toFormValues,
  toResourceBody,
  validateResourceForm,
  type FormErrors,
} from '@/entities/v2-resource'
import { Button, Modal, useToast } from '@/shared/ui'

import {
  usePlaceDetailMutations,
  type AttractionBody,
  type StayBody,
} from '../api/usePlaceDetailMutations'

interface Props {
  open?: boolean
  placeId: number
  /** 숙소 상세인지 관광지 상세인지. 칸만 다르고 저장 방식은 같다(PUT). */
  kind: 'stay' | 'attraction'
  current?: StayDetail | AttractionDetail | null
}

const props = withDefaults(defineProps<Props>(), { open: false, current: null })
const emit = defineEmits<{ 'update:open': [value: boolean] }>()

const fields = computed(() => (props.kind === 'stay' ? STAY_FIELDS : ATTRACTION_FIELDS))
const title = computed(() => (props.kind === 'stay' ? '숙소 상세' : '관광지 상세'))

const values = ref(toFormValues(fields.value, (props.current as Record<string, unknown>) ?? null))
const errors = ref<FormErrors>({})

const toast = useToast()
const { saveStay, saveAttraction } = usePlaceDetailMutations(() => props.placeId)
const isPending = computed(() => saveStay.isPending.value || saveAttraction.isPending.value)

async function submit() {
  errors.value = validateResourceForm(fields.value, values.value, 'create')
  if (Object.keys(errors.value).length) return

  const body = toResourceBody(fields.value, values.value, 'create')
  try {
    if (props.kind === 'stay') await saveStay.mutateAsync(body as unknown as StayBody)
    else await saveAttraction.mutateAsync(body as unknown as AttractionBody)
    toast.success(`${title.value}을(를) 저장했습니다.`)
    emit('update:open', false)
  } catch {
    // 실패 알림은 중앙 에러 토스트가 띄운다.
  }
}
</script>

<template>
  <Modal :open="open" :title="title" @update:open="emit('update:open', $event)">
    <form class="space-y-4" novalidate @submit.prevent="submit">
      <ResourceFormField
        v-for="field in fields"
        :key="field.key"
        :field="field"
        :model-value="values[field.key] ?? ''"
        :error="errors[field.key] ?? ''"
        @update:model-value="values[field.key] = $event"
      />

      <div class="flex justify-end gap-2 pt-2">
        <Button type="button" variant="ghost" size="sm" @click="emit('update:open', false)">
          취소
        </Button>
        <Button type="submit" size="sm" :disabled="isPending">
          {{ isPending ? '저장 중…' : '저장' }}
        </Button>
      </div>
    </form>
  </Modal>
</template>
