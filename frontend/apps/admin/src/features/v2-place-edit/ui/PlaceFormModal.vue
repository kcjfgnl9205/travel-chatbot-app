<script setup lang="ts">
import { computed, ref } from 'vue'

import { PLACE_FIELDS, type Place } from '@/entities/v2-place'
import {
  ResourceFormField,
  toFormValues,
  toResourceBody,
  validateResourceForm,
  type FormErrors,
} from '@/entities/v2-resource'
import { Button, Modal, useToast } from '@/shared/ui'

import {
  usePlaceMutations,
  type PlaceCreateBody,
  type PlaceUpdateBody,
} from '../api/usePlaceMutations'

interface Props {
  open?: boolean
  /** 고칠 장소. 없으면 등록이다. */
  place?: Place | null
}

const props = withDefaults(defineProps<Props>(), { open: false, place: null })
const emit = defineEmits<{ 'update:open': [value: boolean] }>()

const mode = computed<'create' | 'edit'>(() => (props.place ? 'edit' : 'create'))
const values = ref(toFormValues(PLACE_FIELDS, props.place ?? null))
const errors = ref<FormErrors>({})

const toast = useToast()
const { create, update } = usePlaceMutations()
const isPending = computed(() => create.isPending.value || update.isPending.value)

async function submit() {
  errors.value = validateResourceForm(PLACE_FIELDS, values.value, mode.value)
  if (Object.keys(errors.value).length) return

  const body = toResourceBody(PLACE_FIELDS, values.value, mode.value)
  const place = props.place
  try {
    if (place) {
      await update.mutateAsync({ id: place.id, body: body as PlaceUpdateBody })
      toast.success(`'${place.name}'을(를) 고쳤습니다.`)
    } else {
      const created = await create.mutateAsync(body as unknown as PlaceCreateBody)
      toast.success(`'${created.place.name}'을(를) 등록했습니다.`)
    }
    emit('update:open', false)
  } catch {
    // 실패 알림은 중앙 에러 토스트가 띄운다. 적던 값은 그대로 둔다.
  }
}
</script>

<template>
  <Modal
    :open="open"
    :title="mode === 'edit' ? '장소 고치기' : '장소 등록'"
    description="설명은 임베딩 문장에 들어가 추천 결과를 바꿉니다."
    class="max-h-[85vh] max-w-2xl overflow-y-auto"
    @update:open="emit('update:open', $event)"
  >
    <form class="space-y-4" novalidate @submit.prevent="submit">
      <div class="grid gap-4 sm:grid-cols-2">
        <ResourceFormField
          v-for="field in PLACE_FIELDS"
          :key="field.key"
          :field="field"
          :class="field.type === 'multiline' || field.type === 'json' ? 'sm:col-span-2' : ''"
          :model-value="values[field.key] ?? ''"
          :error="errors[field.key] ?? ''"
          @update:model-value="values[field.key] = $event"
        />
      </div>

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
