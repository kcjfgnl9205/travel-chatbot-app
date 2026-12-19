<script setup lang="ts">
import { useId } from 'vue'

import { cn } from '@/shared/lib'

import { PERIOD_PRESETS, usePeriodStore } from '../model/usePeriodStore'

const period = usePeriodStore()
const fromId = useId()
const toId = useId()

const dateClass =
  'h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-700 transition-colors duration-150 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/30 focus:outline-none'
</script>

<template>
  <div class="flex flex-wrap items-center gap-2" role="group" aria-label="조회 기간">
    <div class="inline-flex rounded-lg bg-slate-100 p-0.5">
      <button
        v-for="days in PERIOD_PRESETS"
        :key="days"
        type="button"
        :aria-pressed="period.preset === days"
        :class="
          cn(
            'rounded-md px-3 py-1.5 text-sm font-medium text-slate-500 transition-colors duration-150 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none',
            period.preset === days && 'bg-white text-slate-900 shadow-sm',
          )
        "
        @click="period.selectPreset(days)"
      >
        {{ days === 1 ? '오늘' : `${days}일` }}
      </button>
    </div>

    <div class="flex items-center gap-1.5">
      <label :for="fromId" class="sr-only">시작일</label>
      <input
        :id="fromId"
        type="date"
        :value="period.from"
        :max="period.to"
        :class="dateClass"
        @change="period.setRange(($event.target as HTMLInputElement).value, period.to)"
      />
      <span class="text-slate-400" aria-hidden="true">~</span>
      <label :for="toId" class="sr-only">종료일</label>
      <input
        :id="toId"
        type="date"
        :value="period.to"
        :min="period.from"
        :class="dateClass"
        @change="period.setRange(period.from, ($event.target as HTMLInputElement).value)"
      />
    </div>
  </div>
</template>
