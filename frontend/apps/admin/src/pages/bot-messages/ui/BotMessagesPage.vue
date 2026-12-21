<script setup lang="ts">
import { computed, ref } from 'vue'

import { groupBotMessages, useBotMessagesQuery } from '@/entities/bot-message'
import { BotMessageEditor } from '@/features/bot-message-edit'
import { AsyncContent, Card, useModal } from '@/shared/ui'

import BotMessageList from './BotMessageList.vue'

// 지금은 사용 가이드 카드와 답이 늦을 때만 관리 화면에서 고친다(나머지는 서버 문구 그대로 쓴다).
// 다른 문구도 고치게 하려면 key 를 여기 더한다.
const EDITABLE_KEYS = new Set(['guide.title', 'guide.body', 'slow'])

const { data, isPending, error, refetch } = useBotMessagesQuery()
const items = computed(() => data.value?.items.filter((item) => EDITABLE_KEYS.has(item.key)))
const groups = computed(() => groupBotMessages(items.value ?? []))
const entries = computed(() => groups.value.flatMap((group) => group.entries))

const selectedId = ref<string>()
const selected = computed(
  () => entries.value.find((entry) => entry.id === selectedId.value) ?? entries.value[0],
)

// 다른 문구로 옮기면 편집창이 새로 그려져 고치던 내용이 사라지므로 먼저 묻는다.
const dirty = ref(false)
const modal = useModal()
async function select(id: string) {
  if (id === selected.value?.id) return
  const leave =
    !dirty.value ||
    (await modal.confirm({
      title: '저장하지 않은 문구가 있습니다',
      description: '다른 문구로 옮기면 고친 내용이 사라집니다.',
      confirmText: '버리고 옮기기',
      variant: 'danger',
    }))
  if (leave) selectedId.value = id
}
</script>

<template>
  <Card
    title="봇 문구"
    description="카톡 봇이 보내는 안내 문구입니다. 저장하면 바로 카톡에 반영되고, 이미 보낸 메시지는 바뀌지 않습니다."
  >
    <AsyncContent
      :loading="isPending"
      :error="error"
      :empty="items?.length === 0"
      empty-text="고칠 수 있는 문구가 없습니다."
      :skeleton-rows="8"
      @retry="refetch()"
    >
      <div v-if="items" class="grid gap-6 lg:grid-cols-5">
        <BotMessageList
          class="lg:col-span-2"
          :groups="groups"
          :selected-id="selected?.id"
          @select="select"
        />
        <!-- 목록이 길어 편집창이 스크롤에 밀려 사라지지 않게 붙여 둔다. -->
        <div class="lg:sticky lg:top-6 lg:col-span-3 lg:self-start">
          <BotMessageEditor
            v-if="selected"
            :key="selected.id"
            :entry="selected"
            @dirty="dirty = $event"
          />
        </div>
      </div>
    </AsyncContent>
  </Card>
</template>
