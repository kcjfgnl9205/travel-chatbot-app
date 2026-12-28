<script setup lang="ts">
import { computed, useId } from 'vue'

import { formatNumber } from '@/shared/lib'

import { useAttractionCitiesQuery, useAttractionCountriesQuery } from '../api/useAttractionQueries'
import { UNKNOWN_COUNTRY } from '../model/types'

interface Props {
  /** "전체" 선택지를 둘지. 노출 순서처럼 도시가 꼭 필요한 곳은 false */
  allowAll?: boolean
}

const props = withDefaults(defineProps<Props>(), { allowAll: true })

/** 나라 코드(`JP`), 나라 모름은 `none`. 비우면 전체 */
const country = defineModel<string | undefined>('country', { required: true })
const cityId = defineModel<number | undefined>('cityId', { required: true })

const countryFieldId = useId()
const cityFieldId = useId()

const countries = useAttractionCountriesQuery()
// 나라 안의 도시만 받는다. 서버 최대치(100)를 넘으면 아래에 알린다.
const cities = useAttractionCitiesQuery(
  () => ({ country: country.value, pageSize: '100' }),
  () => country.value !== undefined,
)

const countryOptions = computed(() =>
  (countries.data.value ?? []).map((item) => ({ ...item, value: item.code ?? UNKNOWN_COUNTRY })),
)
const cityOptions = computed(() => cities.data.value?.items ?? [])
const overflow = computed(
  () => (cities.data.value?.pagination.total ?? 0) > cityOptions.value.length,
)

function onCountryChange(event: Event) {
  const value = (event.target as HTMLSelectElement).value
  country.value = value === '' ? undefined : value
  // 다른 나라의 도시가 남아 있으면 조건이 서로 어긋난다.
  cityId.value = undefined
}

function onCityChange(event: Event) {
  const value = (event.target as HTMLSelectElement).value
  cityId.value = value === '' ? undefined : Number(value)
}

const selectClass =
  'h-9 min-w-36 rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-700 transition-colors duration-150 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/30 focus:outline-none disabled:opacity-50'
</script>

<template>
  <div class="flex flex-col gap-1">
    <div class="flex flex-wrap gap-3">
      <div class="flex flex-col gap-1">
        <label :for="countryFieldId" class="text-xs font-medium text-slate-500">나라</label>
        <select
          :id="countryFieldId"
          :value="country ?? ''"
          :disabled="countries.isPending.value"
          :class="selectClass"
          @change="onCountryChange"
        >
          <option v-if="props.allowAll" value="">전체 나라</option>
          <option v-else value="" disabled>나라를 고르세요</option>
          <option v-for="item in countryOptions" :key="item.value" :value="item.value">
            {{ item.name }} ({{ formatNumber(item.total) }})
          </option>
        </select>
      </div>
      <div class="flex flex-col gap-1">
        <label :for="cityFieldId" class="text-xs font-medium text-slate-500">도시</label>
        <select
          :id="cityFieldId"
          :value="cityId ?? ''"
          :disabled="country === undefined || cities.isPending.value"
          :class="selectClass"
          @change="onCityChange"
        >
          <option v-if="props.allowAll" value="">전체 도시</option>
          <option v-else value="" disabled>도시를 고르세요</option>
          <option v-for="city in cityOptions" :key="city.id" :value="city.id">
            {{ city.name }} ({{ formatNumber(city.total) }})
          </option>
        </select>
      </div>
    </div>
    <p v-if="overflow" class="text-xs text-amber-600">도시가 많아 앞의 100곳만 보입니다.</p>
  </div>
</template>
