<script setup lang="ts">
import { computed, reactive, ref, useTemplateRef } from 'vue'

import type { Attraction } from '@/entities/attraction'
import { Button, Input, Modal, useToast } from '@/shared/ui'

import { useUpdateAttractionMutation } from '../api/useUpdateAttractionMutation'
import { useUploadAttractionImageMutation } from '../api/useUploadAttractionImageMutation'
import {
  IMAGE_ACCEPT,
  toForm,
  toPatch,
  validateForm,
  validateImageFile,
  type AttractionFormErrors,
} from '../lib/form'

interface Props {
  open?: boolean
  attraction: Attraction
}

const props = withDefaults(defineProps<Props>(), { open: false })
const emit = defineEmits<{ 'update:open': [value: boolean] }>()

// 사진 업로드는 그 자리에서 저장되므로, 비교 기준(original)도 함께 갱신한다.
const original = ref(toForm(props.attraction))
const form = reactive(toForm(props.attraction))
const errors = ref<AttractionFormErrors>({})
const fileError = ref('')

const patch = computed(() => toPatch(original.value, form))
const dirty = computed(() => Object.keys(patch.value).length > 0)
const preview = computed(() => form.imageUrl.trim())

const toast = useToast()
const update = useUpdateAttractionMutation()
const upload = useUploadAttractionImageMutation()
const busy = computed(() => update.isPending.value || upload.isPending.value)

const fileInput = useTemplateRef<HTMLInputElement>('fileInput')

async function onFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  // 같은 파일을 다시 골라도 change 가 일어나도록 비운다.
  input.value = ''
  if (!file) return
  fileError.value = validateImageFile(file) ?? ''
  if (fileError.value) return
  try {
    const saved = await upload.mutateAsync({ id: props.attraction.id, file })
    form.imageUrl = saved.imageUrl ?? ''
    original.value = { ...original.value, imageUrl: form.imageUrl }
    toast.success('사진을 바꿨습니다.')
  } catch {
    // 실패 알림은 중앙 에러 토스트가 띄운다.
  }
}

async function submit() {
  errors.value = validateForm(form)
  if (Object.keys(errors.value).length > 0 || !dirty.value) return
  try {
    await update.mutateAsync({ id: props.attraction.id, patch: patch.value })
    toast.success(`'${form.name.trim()}'을(를) 저장했습니다.`)
    emit('update:open', false)
  } catch {
    // 실패 알림은 중앙 에러 토스트가 띄운다. 입력한 값은 그대로 둔다.
  }
}
</script>

<template>
  <Modal
    :open="open"
    title="관광지 수정"
    :description="`${attraction.country} · ${attraction.city}`"
    class="max-w-lg"
    @update:open="emit('update:open', $event)"
  >
    <form class="space-y-4" novalidate @submit.prevent="submit">
      <div class="flex items-center gap-4">
        <div
          class="flex h-20 w-28 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100 text-xs text-slate-400"
        >
          <img
            v-if="preview"
            :src="preview"
            :alt="`${form.name} 사진 미리보기`"
            class="h-full w-full object-cover"
          />
          <span v-else>사진 없음</span>
        </div>
        <div class="space-y-1.5">
          <input
            ref="fileInput"
            type="file"
            :accept="IMAGE_ACCEPT"
            class="sr-only"
            tabindex="-1"
            aria-hidden="true"
            @change="onFile"
          />
          <Button
            type="button"
            variant="secondary"
            size="sm"
            :disabled="busy"
            @click="fileInput?.click()"
          >
            {{ upload.isPending.value ? '올리는 중…' : '사진 파일 올리기' }}
          </Button>
          <p class="text-xs text-slate-500">JPEG·PNG·WebP, 5MB까지. 올리면 바로 저장됩니다.</p>
          <p v-if="fileError" class="text-xs text-red-600" role="alert">{{ fileError }}</p>
        </div>
      </div>

      <Input v-model="form.name" label="이름" size="sm" :error="errors.name" />
      <div>
        <Input v-model="form.area" label="위치" size="sm" placeholder="예: 주오구" />
        <p class="mt-1 text-xs text-slate-500">카드 설명 한 줄입니다. 도시 이름은 쓰지 않습니다.</p>
      </div>
      <div>
        <Input
          v-model="form.nameEn"
          label="영문·현지 이름"
          size="sm"
          placeholder="예: Osaka Castle"
        />
        <p class="mt-1 text-xs text-slate-500">카드에는 안 나가고, 사진을 찾을 때만 씁니다.</p>
      </div>
      <Input
        v-model="form.imageUrl"
        label="사진 주소"
        size="sm"
        type="url"
        placeholder="https://"
        :error="errors.imageUrl"
      />

      <div class="flex justify-end gap-2 pt-2">
        <Button type="button" variant="ghost" size="sm" @click="emit('update:open', false)">
          취소
        </Button>
        <Button type="submit" size="sm" :disabled="!dirty || busy">
          {{ update.isPending.value ? '저장 중…' : '저장' }}
        </Button>
      </div>
    </form>
  </Modal>
</template>
