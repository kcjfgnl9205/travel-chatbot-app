<script setup lang="ts">
import { AsyncContent, Modal, useToast } from '@/shared/ui'

import { useRegionTags } from '../api/useRegionTags'

import TagPickerModal from './TagPickerModal.vue'

import type { TagInput } from '../lib/tagSelection'

interface Props {
  open?: boolean
  regionId: number
  regionName: string
}

const props = withDefaults(defineProps<Props>(), { open: false })
const emit = defineEmits<{ 'update:open': [value: boolean] }>()

const toast = useToast()
const { query, save } = useRegionTags(props.regionId)
const { data, isPending, error, refetch } = query

async function submit(tags: TagInput[]) {
  try {
    await save.mutateAsync(tags)
    toast.success(`'${props.regionName}' 태그를 저장했습니다.`)
    emit('update:open', false)
  } catch {
    // 실패 알림은 중앙 에러 토스트가 띄운다.
  }
}
</script>

<template>
  <!-- 붙어 있던 태그를 받은 뒤에 고르기 창을 띄운다 — 빈 채로 열면 저장할 때 다 지워진다. -->
  <TagPickerModal
    v-if="data"
    :open="open"
    :title="`${regionName} 태그`"
    description="지역 전체의 분위기입니다. 아직 챗봇 추천에는 쓰이지 않습니다."
    :tags="data"
    :saving="save.isPending.value"
    @save="submit"
    @update:open="emit('update:open', $event)"
  />
  <Modal
    v-else
    :open="open"
    :title="`${regionName} 태그`"
    @update:open="emit('update:open', $event)"
  >
    <AsyncContent :loading="isPending" :error="error" :skeleton-rows="6" @retry="refetch()" />
  </Modal>
</template>
