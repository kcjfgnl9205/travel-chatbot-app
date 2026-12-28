<script setup lang="ts">
import { computed, ref } from 'vue'

import type { Place } from '@/entities/place'
import { Button, Input, Modal, useToast } from '@/shared/ui'

import { useUpdatePlaceCountryMutation } from '../api/useUpdatePlaceCountryMutation'

interface Props {
  open?: boolean
  place: Place
}

const props = withDefaults(defineProps<Props>(), { open: false })
const emit = defineEmits<{ 'update:open': [value: boolean] }>()

const value = ref(props.place.countryCode ?? '')
const error = ref('')
const current = computed(() =>
  props.place.countryCode ? `${props.place.country} (${props.place.countryCode})` : '나라 미상',
)

const toast = useToast()
const { mutateAsync, isPending } = useUpdatePlaceCountryMutation()

async function save(countryCode: string | null) {
  try {
    const saved = await mutateAsync({ id: props.place.id, countryCode })
    toast.success(`'${saved.name}'의 나라를 ${saved.country}(으)로 바꿨습니다.`)
    emit('update:open', false)
  } catch {
    // 없는 나라 등 실패 알림은 중앙 에러 토스트가 띄운다. 입력은 그대로 둔다.
  }
}

function submit() {
  const code = value.value.trim()
  error.value = code ? '' : '나라를 입력하세요. 모르면 "나라 미상으로"를 누릅니다.'
  if (code) void save(code)
}
</script>

<template>
  <Modal
    :open="open"
    title="나라 고치기"
    :description="`${place.name} · 지금: ${current}`"
    @update:open="emit('update:open', $event)"
  >
    <form class="space-y-4" novalidate @submit.prevent="submit">
      <div>
        <Input
          v-model="value"
          label="나라"
          size="sm"
          placeholder="예: VN · 베트남 · vietnam"
          :error="error"
        />
        <p class="mt-1 text-xs text-slate-500">
          코드·한국어·영문 이름 모두 됩니다. 세부 지역은 따라 바뀌지 않아 하나씩 고칩니다.
        </p>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2 pt-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          :disabled="isPending || place.countryCode === null"
          @click="save(null)"
        >
          나라 미상으로
        </Button>
        <div class="flex gap-2">
          <Button type="button" variant="ghost" size="sm" @click="emit('update:open', false)">
            취소
          </Button>
          <Button type="submit" size="sm" :disabled="isPending">
            {{ isPending ? '저장 중…' : '저장' }}
          </Button>
        </div>
      </div>
    </form>
  </Modal>
</template>
