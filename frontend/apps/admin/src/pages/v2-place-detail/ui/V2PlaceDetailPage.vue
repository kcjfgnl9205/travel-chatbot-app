<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { mapLinkOf, usePlaceQuery } from '@/entities/v2-place'
import {
  PlaceDetailModal,
  PlaceFacilitiesModal,
  PlaceFormModal,
  PlaceHoursModal,
  PlaceImageEditor,
  PlaceTagsModal,
  useEmbeddingMutations,
  usePlaceDetailMutations,
  usePlaceMutations,
} from '@/features/v2-place-edit'
import { AppRoute } from '@/shared/config/routes'
import { formatDateTime } from '@/shared/lib'
import { AsyncContent, Button, Card, useModal, useToast } from '@/shared/ui'

import PlaceChildrenCard from './PlaceChildrenCard.vue'
import PlaceExtrasCard from './PlaceExtrasCard.vue'
import PlaceInfoCard from './PlaceInfoCard.vue'
import PlaceKindCard, { type PlaceKind } from './PlaceKindCard.vue'

const route = useRoute()
const router = useRouter()
const id = computed(() => Number(route.params.id))

const { data: detail, isPending, error, refetch } = usePlaceQuery(id)

const modal = useModal()
const toast = useToast()
const { remove } = usePlaceMutations()
const { removeStay, removeAttraction } = usePlaceDetailMutations(() => id.value)
const { generateTags, rebuildEmbedding } = useEmbeddingMutations()

const open = (component: unknown, props: Record<string, unknown>) =>
  modal.open(component as never, { placeId: id.value, ...props }, { once: false })

function openExtras(kind: 'stay' | 'attraction' | 'hours' | 'tags' | 'facilities') {
  const current = detail.value
  if (!current) return
  if (kind === 'hours') return open(PlaceHoursModal, { hours: current.hours })
  if (kind === 'tags') return open(PlaceTagsModal, { tags: current.tags })
  if (kind === 'facilities') return open(PlaceFacilitiesModal, { facilities: current.facilities })
  return open(PlaceDetailModal, { kind, current: current[kind] })
}

async function removeKind(kind: PlaceKind) {
  const title = kind === 'stay' ? '숙소 상세' : '관광지 상세'
  const ok = await modal.confirm({
    title: `${title}를 지울까요?`,
    description:
      kind === 'stay'
        ? '장소는 그대로 남습니다. 객실이 있으면 객실을 먼저 지워야 합니다.'
        : '장소는 그대로 남습니다.',
    confirmText: '지우기',
    variant: 'danger',
  })
  if (!ok) return
  try {
    await (kind === 'stay' ? removeStay : removeAttraction).mutateAsync()
    toast.success(`${title}를 지웠습니다.`)
  } catch {
    // 실패 알림은 중앙 에러 토스트가 띄운다.
  }
}

/** 객실·예약 링크는 숙소에만 붙는다. 종류를 바꾸기 전 것이 남았으면 지울 수 있게 보인다. */
const isStay = computed(() => detail.value?.place.category === 'STAY')

async function runTags() {
  try {
    const result = await generateTags.mutateAsync(id.value)
    toast.success(`태그 ${result.tags.length}개를 만들었습니다.`)
  } catch {
    // 실패 알림은 중앙 에러 토스트가 띄운다.
  }
}

async function runEmbedding() {
  try {
    await rebuildEmbedding.mutateAsync(id.value)
    toast.success('임베딩을 다시 만들었습니다.')
  } catch {
    // 실패 알림은 중앙 에러 토스트가 띄운다.
  }
}

async function removePlace() {
  const place = detail.value?.place
  if (!place) return
  const ok = await modal.confirm({
    title: `'${place.name}'을(를) 지울까요?`,
    description:
      '클릭·코스 기록이 가리키는 장소는 지울 수 없습니다. 추천에서만 빼려면 고치기에서 "추천에 쓰나"를 끄세요.',
    confirmText: '지우기',
    variant: 'danger',
  })
  if (!ok) return
  try {
    await remove.mutateAsync(place.id)
    toast.success(`'${place.name}'을(를) 지웠습니다.`)
    await router.push({ path: AppRoute.V2Places })
  } catch {
    // 실패 알림은 중앙 에러 토스트가 띄운다.
  }
}

const mapLink = computed(() => (detail.value ? mapLinkOf(detail.value.place) : null))

const embeddingText = computed(() => {
  const embedding = detail.value?.embedding
  if (!embedding) return '아직 없습니다. 다시 만들기를 누르세요.'
  const when = formatDateTime(embedding.createdAt)
  return `${embedding.model} · ${when}${embedding.stale ? ' · 자료가 더 새롭습니다' : ''}`
})
</script>

<template>
  <AsyncContent :loading="isPending" :error="error" :skeleton-rows="10" @retry="refetch()">
    <div v-if="detail" class="space-y-5">
      <Card :title="detail.place.name" :description="detail.place.address ?? '주소 없음'">
        <template #actions>
          <a
            v-if="mapLink"
            :href="mapLink.url"
            target="_blank"
            rel="noopener noreferrer"
            class="self-center px-2 text-sm font-medium text-slate-700 underline"
          >
            {{ mapLink.label }}에서 보기
          </a>
          <Button
            size="sm"
            variant="ghost"
            @click="modal.open(PlaceFormModal, { place: detail.place }, { once: false })"
          >
            고치기
          </Button>
          <Button size="sm" variant="ghost" @click="removePlace">지우기</Button>
        </template>
        <PlaceInfoCard :place="detail.place" />
      </Card>

      <Card title="썸네일" description="사용자 카드에는 썸네일·이름·지역만 나갑니다.">
        <PlaceImageEditor :place="detail.place" />
      </Card>

      <PlaceKindCard :detail="detail" @edit="openExtras" @remove="removeKind" />

      <PlaceChildrenCard
        v-if="isStay || detail.roomCount > 0"
        :place-id="id"
        resource-key="room-types"
        :blocked="detail.stay ? '' : '숙소 상세를 먼저 채워야 객실을 등록할 수 있습니다.'"
      />
      <PlaceChildrenCard
        v-if="isStay || detail.links.length > 0"
        :place-id="id"
        resource-key="place-links"
      />

      <PlaceExtrasCard
        :detail="detail"
        @edit-hours="openExtras('hours')"
        @edit-tags="openExtras('tags')"
        @edit-facilities="openExtras('facilities')"
      />

      <Card title="임베딩" description="장소·태그·시설을 고쳤으면 다시 만들어야 추천에 반영됩니다.">
        <template #actions>
          <Button
            size="sm"
            variant="ghost"
            :disabled="generateTags.isPending.value"
            @click="runTags"
          >
            {{ generateTags.isPending.value ? '만드는 중…' : 'AI 태그 생성' }}
          </Button>
          <Button size="sm" :disabled="rebuildEmbedding.isPending.value" @click="runEmbedding">
            {{ rebuildEmbedding.isPending.value ? '만드는 중…' : '다시 만들기' }}
          </Button>
        </template>
        <div class="space-y-2 text-sm">
          <p :class="detail.embedding?.stale ? 'text-amber-600' : 'text-slate-600'">
            {{ embeddingText }}
          </p>
          <p
            v-if="detail.embedding"
            class="rounded-xl border border-slate-200/70 bg-slate-50/60 p-3 whitespace-pre-line text-slate-700"
          >
            {{ detail.embedding.sourceTxt }}
          </p>
        </div>
      </Card>
    </div>
  </AsyncContent>
</template>
