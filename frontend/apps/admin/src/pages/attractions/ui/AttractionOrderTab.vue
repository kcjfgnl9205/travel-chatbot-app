<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import { CountryCitySelect, useAttractionOrderQuery } from '@/entities/attraction'
import type { AttractionOrderItem } from '@/entities/attraction'
import { useFillAttractionImagesMutation } from '@/features/attraction-fill-images'
import {
  isSameOrder,
  moveItem,
  slotAt,
  useReorderAttractionsMutation,
} from '@/features/attraction-reorder'
import { formatNumber } from '@/shared/lib'
import { AsyncContent, Button, Card, useToast } from '@/shared/ui'

import AttractionOrderRow from './AttractionOrderRow.vue'

const country = ref<string | undefined>()
const cityId = ref<number | undefined>()
const { data, isPending, isFetching, error, refetch } = useAttractionOrderQuery(cityId)

// 저장 전까지 바꾼 순서는 화면에만 둔다. 서버 값이 새로 오면(도시 변경·저장 후) 덮어쓴다.
const draft = ref<AttractionOrderItem[]>([])
watch(data, (order) => (draft.value = order ? [...order.items] : []), { immediate: true })

const originalIds = computed(() => data.value?.items.map((item) => item.id) ?? [])
const dirty = computed(
  () =>
    !isSameOrder(
      draft.value.map((item) => item.id),
      originalIds.value,
    ),
)

const rows = computed(() =>
  draft.value.map((item, index) => ({
    item,
    slot: slotAt(index, data.value?.cardLimit ?? 0, data.value?.pageSize ?? 1),
  })),
)

// 카드 장이 바뀌는 자리에 제목을 끼운다 — 두 번째 장부터는 "더 보기" 를 눌러야 보인다.
function groupTitle(index: number): string | null {
  const current = rows.value[index]!.slot
  const previous = rows.value[index - 1]?.slot
  if (previous && previous.cardPage === current.cardPage && previous.shown === current.shown) {
    return null
  }
  if (!current.shown) return '카드에 안 나감 (최대 개수 초과)'
  return current.cardPage === 1 ? '카드 1장' : `카드 ${current.cardPage}장 · 더 보기`
}

function move(index: number, delta: -1 | 1) {
  draft.value = moveItem(draft.value, index, index + delta)
}

const toast = useToast()
const { mutateAsync: reorder, isPending: saving } = useReorderAttractionsMutation()

async function save() {
  try {
    // 한 도시의 id 를 빠짐없이 보내야 순서가 섞이지 않는다.
    await reorder(draft.value.map((item) => item.id))
    toast.success('노출 순서를 저장했습니다.')
  } catch {
    // 실패 알림은 중앙 에러 토스트가 띄운다. 바꾼 순서는 그대로 두어 다시 저장할 수 있다.
  }
}

const { mutateAsync: fillImages, isPending: filling } = useFillAttractionImagesMutation()
const emptyImages = computed(() => draft.value.filter((item) => !item.imageUrl).length)

async function fill() {
  if (!data.value) return
  try {
    const result = await fillImages(data.value.city.slug)
    const missing = result.missing ? `, ${result.missing}곳은 위키미디어에 사진이 없습니다` : ''
    toast.success(`${result.city} 사진 ${result.filled}곳을 채웠습니다${missing}.`)
  } catch {
    // 실패 알림은 중앙 에러 토스트가 띄운다.
  }
}

const description = computed(() => {
  const order = data.value
  if (!order) return '나라와 도시를 고르면 카톡 카드에 실제로 나가는 순서를 보여 줍니다.'
  return `${order.city.name} · ${formatNumber(order.total)}곳 중 ${formatNumber(order.shownCount)}곳 노출 (최대 ${order.cardLimit}곳, 한 장 ${order.pageSize}줄)`
})
</script>

<template>
  <Card title="노출 순서" :description="description">
    <template v-if="data" #actions>
      <!-- 채우고 나면 순서를 새로 받아 와 저장 안 한 순서가 덮이므로, 바꾸는 중에는 막는다. -->
      <Button
        variant="secondary"
        size="sm"
        :disabled="emptyImages === 0 || dirty || filling || saving"
        :title="dirty ? '순서를 먼저 저장하거나 되돌리세요.' : undefined"
        @click="fill"
      >
        {{ filling ? '사진 찾는 중…' : `빈 사진 채우기 (${emptyImages})` }}
      </Button>
      <Button
        variant="ghost"
        size="sm"
        :disabled="!dirty || saving"
        @click="draft = [...data.items]"
      >
        되돌리기
      </Button>
      <Button size="sm" :disabled="!dirty || saving || isFetching" @click="save">
        {{ saving ? '저장 중…' : '순서 저장' }}
      </Button>
    </template>

    <div class="space-y-5">
      <CountryCitySelect v-model:country="country" v-model:city-id="cityId" :allow-all="false" />

      <AsyncContent
        v-if="cityId !== undefined"
        :loading="isPending"
        :error="error"
        :empty="data?.items.length === 0"
        empty-text="이 도시에 등록된 관광지가 없습니다."
        :skeleton-rows="6"
        @retry="refetch()"
      >
        <p v-if="dirty" class="mb-3 text-sm text-amber-700" role="status">
          저장하지 않은 변경이 있습니다. 아래 번호는 저장 후 나갈 순서입니다.
        </p>
        <ol class="space-y-2">
          <template v-for="(row, index) in rows" :key="row.item.id">
            <li
              v-if="groupTitle(index)"
              class="pt-3 text-xs font-semibold tracking-wide text-slate-400 first:pt-0"
              aria-hidden="true"
            >
              {{ groupTitle(index) }}
            </li>
            <AttractionOrderRow
              :item="row.item"
              :placement="row.slot"
              :is-first="index === 0"
              :is-last="index === rows.length - 1"
              @move="move(index, $event)"
            />
          </template>
        </ol>
      </AsyncContent>
    </div>
  </Card>
</template>
