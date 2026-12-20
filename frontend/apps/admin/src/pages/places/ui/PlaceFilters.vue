<script setup lang="ts">
import { computed, ref, useId } from 'vue'

import { UNKNOWN_COUNTRY, useAttractionCountriesQuery } from '@/entities/attraction'
import { PLACE_KIND_LABELS, type PlaceKind, type PlacesQuery } from '@/entities/place'

export type PlaceFilterValue = Pick<PlacesQuery, 'q' | 'country' | 'kind' | 'dictionary'>

const filters = defineModel<PlaceFilterValue>({ required: true })

const ids = { q: useId(), country: useId(), kind: useId(), dictionary: useId() }
const draft = ref(filters.value.q ?? '')

// 나라 목록 API 는 관광지 쪽에만 있다 — 관광지가 없는 나라는 여기 안 나오지만 검색으로 찾을 수 있다.
const countries = useAttractionCountriesQuery()
const countryOptions = computed(() =>
  (countries.data.value ?? []).filter((item) => item.code !== null),
)
const kinds = Object.entries(PLACE_KIND_LABELS) as [PlaceKind, string][]

function set<K extends keyof PlaceFilterValue>(key: K, value: string) {
  filters.value = { ...filters.value, [key]: value === '' ? undefined : value }
}

const fieldClass =
  'h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-700 transition-colors duration-150 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/30 focus:outline-none'
const labelClass = 'text-xs font-medium text-slate-500'
</script>

<template>
  <form
    class="flex flex-wrap items-end gap-3"
    role="search"
    @submit.prevent="set('q', draft.trim())"
  >
    <div class="flex min-w-48 flex-1 flex-col gap-1">
      <label :for="ids.q" :class="labelClass">이름 검색</label>
      <input
        :id="ids.q"
        v-model="draft"
        type="search"
        placeholder="이름·슬러그"
        :class="fieldClass"
      />
    </div>
    <div class="flex flex-col gap-1">
      <label :for="ids.country" :class="labelClass">나라</label>
      <select
        :id="ids.country"
        :value="filters.country ?? ''"
        :class="fieldClass"
        @change="set('country', ($event.target as HTMLSelectElement).value)"
      >
        <option value="">전체 나라</option>
        <option :value="UNKNOWN_COUNTRY">나라 미상</option>
        <option v-for="item in countryOptions" :key="item.code!" :value="item.code!">
          {{ item.name }}
        </option>
      </select>
    </div>
    <div class="flex flex-col gap-1">
      <label :for="ids.kind" :class="labelClass">종류</label>
      <select
        :id="ids.kind"
        :value="filters.kind ?? ''"
        :class="fieldClass"
        @change="set('kind', ($event.target as HTMLSelectElement).value)"
      >
        <option value="">전체</option>
        <option v-for="[value, label] in kinds" :key="value" :value="value">{{ label }}</option>
      </select>
    </div>
    <div class="flex flex-col gap-1">
      <label :for="ids.dictionary" :class="labelClass">도시 사전</label>
      <select
        :id="ids.dictionary"
        :value="filters.dictionary ?? ''"
        :class="fieldClass"
        @change="set('dictionary', ($event.target as HTMLSelectElement).value)"
      >
        <option value="">전체</option>
        <option value="true">사전에 있음</option>
        <option value="false">모델이 등록 (검수 대상)</option>
      </select>
    </div>
    <button
      type="submit"
      class="h-9 rounded-lg bg-emerald-600 px-3 text-sm font-medium text-white transition-colors duration-150 hover:bg-emerald-700 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
    >
      검색
    </button>
  </form>
</template>
