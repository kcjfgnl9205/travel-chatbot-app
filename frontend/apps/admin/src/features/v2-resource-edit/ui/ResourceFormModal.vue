<script setup lang="ts">
import { computed, ref } from 'vue'

import type { ResourceRow, V2ResourceConfig } from '@/entities/v2-resource'
import { Button, Modal, useToast } from '@/shared/ui'

import { useV2ResourceMutations } from '../api/useV2ResourceMutations'
import { toFormValues, toResourceBody, validateResourceForm, type FormErrors } from '../lib/form'

import ResourceFormField from './ResourceFormField.vue'

interface Props {
  open?: boolean
  config: V2ResourceConfig
  /** 고칠 줄. 없으면 등록이다. */
  row?: ResourceRow | null
}

const props = withDefaults(defineProps<Props>(), { open: false, row: null })
const emit = defineEmits<{ 'update:open': [value: boolean] }>()

const mode = computed<'create' | 'edit'>(() => (props.row ? 'edit' : 'create'))
const values = ref(toFormValues(props.config.fields, props.row))
const errors = ref<FormErrors>({})

// 고칠 수 없는 칸은 수정할 때 아예 보여 주지 않는다 — 서버가 받지 않는다.
const fields = computed(() =>
  props.config.fields.filter((field) => mode.value === 'create' || !field.immutable),
)

const toast = useToast()
const { create, update } = useV2ResourceMutations(() => props.config)
const isPending = computed(() => create.isPending.value || update.isPending.value)

async function submit() {
  const config = props.config
  // 등록·수정이 열린 표에서만 이 폼이 열린다. 아니면 화면이 단추를 그리지 않는다.
  if (config.ops !== 'full') return

  errors.value = validateResourceForm(config.fields, values.value, mode.value)
  if (Object.keys(errors.value).length) return

  const body = toResourceBody(config.fields, values.value, mode.value)
  const row = props.row
  try {
    if (row) {
      await update.mutateAsync({ id: String(row[config.idKey]), body })
      toast.success(`${config.label}을(를) 고쳤습니다.`)
    } else {
      await create.mutateAsync(body)
      toast.success(`${config.label}을(를) 등록했습니다.`)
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
    :title="`${config.label} ${mode === 'edit' ? '고치기' : '등록'}`"
    :description="config.description"
    @update:open="emit('update:open', $event)"
  >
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
