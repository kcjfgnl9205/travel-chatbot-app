<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'

import type { Place } from '@/entities/v2-place'
import { IMAGE_ACCEPT, validateImageFile } from '@/shared/lib'
import { Button, useModal, useToast } from '@/shared/ui'

import { FINDABLE_CATEGORIES, usePlaceImageMutations } from '../api/usePlaceImageMutations'

interface Props {
  place: Place
}

const props = defineProps<Props>()

const modal = useModal()
const toast = useToast()
const { upload, find, clear } = usePlaceImageMutations()
const busy = computed(() => upload.isPending.value || find.isPending.value || clear.isPending.value)
const findable = computed(
  () => !props.place.imageUrl && FINDABLE_CATEGORIES.includes(props.place.category),
)

const fileInput = useTemplateRef<HTMLInputElement>('fileInput')
const fileError = ref('')

async function onFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  // 같은 파일을 다시 골라도 change 가 일어나도록 비운다.
  input.value = ''
  if (!file) return
  fileError.value = validateImageFile(file) ?? ''
  if (fileError.value) return
  try {
    await upload.mutateAsync({ id: props.place.id, file })
    toast.success('썸네일을 바꿨습니다.')
  } catch {
    // 실패 알림은 중앙 에러 토스트가 띄운다.
  }
}

async function runFind() {
  try {
    const result = await find.mutateAsync(props.place.id)
    if (result.place.imageUrl) toast.success('위키미디어에서 사진을 찾았습니다.')
    else toast.info('사진을 못 찾았습니다. 영문 이름을 적고 다시 찾거나 직접 올려 주세요.')
  } catch {
    // 실패 알림은 중앙 에러 토스트가 띄운다.
  }
}

async function runClear() {
  const ok = await modal.confirm({
    title: '썸네일을 뺄까요?',
    description: '카드에는 사진 없이 이름과 지역만 나갑니다.',
    confirmText: '빼기',
    variant: 'danger',
  })
  if (!ok) return
  try {
    await clear.mutateAsync(props.place.id)
    toast.success('썸네일을 뺐습니다.')
  } catch {
    // 실패 알림은 중앙 에러 토스트가 띄운다.
  }
}
</script>

<template>
  <div class="flex flex-wrap items-center gap-4">
    <div
      class="flex h-32 w-32 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-100 text-xs text-slate-400"
    >
      <img
        v-if="place.imageUrl"
        :src="place.imageUrl"
        :alt="`${place.name} 썸네일`"
        class="h-full w-full object-cover"
      />
      <span v-else>사진 없음</span>
    </div>
    <div class="space-y-2">
      <div class="flex flex-wrap gap-2">
        <input
          ref="fileInput"
          type="file"
          :accept="IMAGE_ACCEPT"
          class="sr-only"
          tabindex="-1"
          aria-hidden="true"
          @change="onFile"
        />
        <Button size="sm" variant="secondary" :disabled="busy" @click="fileInput?.click()">
          {{ upload.isPending.value ? '올리는 중…' : '사진 올리기' }}
        </Button>
        <Button v-if="findable" size="sm" variant="secondary" :disabled="busy" @click="runFind">
          {{ find.isPending.value ? '찾는 중…' : '위키미디어에서 찾기' }}
        </Button>
        <Button v-if="place.imageUrl" size="sm" variant="ghost" :disabled="busy" @click="runClear">
          빼기
        </Button>
      </div>
      <p class="text-xs text-slate-500">
        JPEG·PNG·WebP, 5MB까지. 바로 저장됩니다. 사용 허락을 받은 사진만 올려 주세요.
      </p>
      <a
        v-if="place.imageSource"
        :href="place.imageSource"
        target="_blank"
        rel="noopener noreferrer"
        class="text-xs text-slate-600 underline"
      >
        사진 출처 보기
      </a>
      <p v-if="fileError" class="text-xs text-red-600" role="alert">{{ fileError }}</p>
    </div>
  </div>
</template>
