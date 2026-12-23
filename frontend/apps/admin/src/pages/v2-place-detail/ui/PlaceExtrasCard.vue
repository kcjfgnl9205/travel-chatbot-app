<script setup lang="ts">
import {
  ATTRACTION_TYPE_LABELS,
  DAY_LABELS,
  FACILITY_STATUS_LABELS,
  STAY_TYPE_LABELS,
  TAG_SOURCE_LABELS,
  type PlaceDetail,
} from '@/entities/v2-place'
import { Badge, Button, Card } from '@/shared/ui'

interface Props {
  detail: PlaceDetail
}

defineProps<Props>()
const emit = defineEmits<{
  editStay: []
  editAttraction: []
  editHours: []
  editTags: []
  editFacilities: []
}>()

/** 비어 있는 날은 "모름" 이다 — 서버에 줄이 없다는 뜻 (설계서 4장). */
function hourText(detail: PlaceDetail, day: number): string {
  const found = detail.hours.find((hour) => hour.dayOfWeek === day)
  if (!found) return '모름'
  if (!found.open && !found.close) return '휴무'
  return `${found.open ?? '?'}~${found.close ?? '?'}`
}
</script>

<template>
  <div class="grid gap-5 lg:grid-cols-2">
    <Card title="종류별 상세" description="숙소면 숙소 상세를, 관광지면 관광지 상세를 채웁니다.">
      <template #actions>
        <Button size="sm" variant="ghost" @click="emit('editStay')">숙소</Button>
        <Button size="sm" variant="ghost" @click="emit('editAttraction')">관광지</Button>
      </template>
      <div class="space-y-2 text-sm">
        <p v-if="detail.stay" class="text-slate-700">
          숙소 · {{ STAY_TYPE_LABELS[detail.stay.stayType] ?? detail.stay.stayType }}
          <span v-if="detail.stay.starRating"> · {{ detail.stay.starRating }}성</span>
          <span v-if="detail.stay.checkinTime">
            · 체크인 {{ detail.stay.checkinTime }}/{{ detail.stay.checkoutTime ?? '?' }}
          </span>
          <span v-if="detail.stay.minPrice"> · 최저 {{ detail.stay.minPrice }}원</span>
        </p>
        <p v-if="detail.attraction" class="text-slate-700">
          관광지 ·
          {{
            ATTRACTION_TYPE_LABELS[detail.attraction.attractionType] ??
            detail.attraction.attractionType
          }}
          <span v-if="detail.attraction.admissionFee !== null">
            · 입장료 {{ detail.attraction.admissionFee }}원
          </span>
          <span v-if="detail.attraction.bestTime"> · {{ detail.attraction.bestTime }}</span>
        </p>
        <p v-if="!detail.stay && !detail.attraction" class="text-slate-500">아직 없습니다.</p>
        <p class="text-slate-500">
          객실 종류 {{ detail.roomCount }}개 · 예약 링크 {{ detail.links.length }}개
        </p>
      </div>
    </Card>

    <Card title="영업시간" description="보낸 요일만 남습니다. 비어 있으면 모름입니다.">
      <template #actions>
        <Button size="sm" variant="ghost" @click="emit('editHours')">고치기</Button>
      </template>
      <ul class="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
        <li v-for="(label, day) in DAY_LABELS" :key="label" class="flex gap-2">
          <span class="w-5 shrink-0 text-slate-500">{{ label }}</span>
          <span class="text-slate-800">{{ hourText(detail, day) }}</span>
        </li>
      </ul>
    </Card>

    <Card title="태그" description="점수가 높을수록 먼저 추천합니다.">
      <template #actions>
        <Button size="sm" variant="ghost" @click="emit('editTags')">고치기</Button>
      </template>
      <ul v-if="detail.tags.length" class="flex flex-wrap gap-1.5">
        <li v-for="tag in detail.tags" :key="tag.tagId">
          <Badge size="sm" :variant="tag.source === 'MANUAL' ? 'primary' : 'neutral'">
            {{ tag.name }} {{ tag.score.toFixed(1) }} ·
            {{ TAG_SOURCE_LABELS[tag.source] ?? tag.source }}
          </Badge>
        </li>
      </ul>
      <p v-else class="text-sm text-slate-500">아직 없습니다.</p>
    </Card>

    <Card title="시설" description="확인한 것만 둡니다. 모름은 줄이 없습니다.">
      <template #actions>
        <Button size="sm" variant="ghost" @click="emit('editFacilities')">고치기</Button>
      </template>
      <ul v-if="detail.facilities.length" class="flex flex-wrap gap-1.5">
        <li v-for="item in detail.facilities" :key="item.facilityId">
          <Badge size="sm" :variant="item.status === 'YES' ? 'success' : 'danger'">
            {{ item.name }} · {{ FACILITY_STATUS_LABELS[item.status] ?? item.status }}
          </Badge>
        </li>
      </ul>
      <p v-else class="text-sm text-slate-500">아직 없습니다.</p>
    </Card>
  </div>
</template>
