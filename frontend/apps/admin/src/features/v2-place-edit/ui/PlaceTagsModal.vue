<script setup lang="ts">
import type { PlaceTag } from '@/entities/v2-place'
import { useToast } from '@/shared/ui'

import { usePlaceDetailMutations } from '../api/usePlaceDetailMutations'

import TagPickerModal from './TagPickerModal.vue'

import type { TagInput } from '../lib/tagSelection'

interface Props {
  open?: boolean
  placeId: number
  tags?: PlaceTag[]
}

const props = withDefaults(defineProps<Props>(), { open: false, tags: () => [] })
const emit = defineEmits<{ 'update:open': [value: boolean] }>()

const toast = useToast()
const { saveTags } = usePlaceDetailMutations(() => props.placeId)

async function save(tags: TagInput[]) {
  try {
    await saveTags.mutateAsync({ tags })
    toast.success('태그를 저장했습니다.')
    emit('update:open', false)
  } catch {
    // 실패 알림은 중앙 에러 토스트가 띄운다.
  }
}
</script>

<template>
  <TagPickerModal
    :open="open"
    title="태그"
    description="0.9~1 가장 먼저 추천 · 0.7~0.8 잘 어울림 · 0.4~0.6 무난. 고친 태그는 AI 로 다시 생성해도 남습니다."
    :tags="tags"
    :saving="saveTags.isPending.value"
    @save="save"
    @update:open="emit('update:open', $event)"
  />
</template>
