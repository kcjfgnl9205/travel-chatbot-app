import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

import { recentRange, seoulToday } from '../lib/period'

// 1 은 '오늘'(오늘 하루) 이다.
export const PERIOD_PRESETS = [1, 7, 14, 30] as const
export type PeriodPreset = (typeof PERIOD_PRESETS)[number]

/**
 * 통계 화면들이 함께 쓰는 조회 기간. 대시보드에서 고른 기간이 순위·대화 로그로
 * 넘어가도 유지되도록 스토어에 둔다.
 */
export const usePeriodStore = defineStore('period', () => {
  const initial = recentRange(7, seoulToday())
  const from = ref(initial.from)
  const to = ref(initial.to)
  /** 직접 날짜를 고르면 null 이 된다 */
  const preset = ref<PeriodPreset | null>(7)

  const query = computed(() => ({ from: from.value, to: to.value }))

  function selectPreset(days: PeriodPreset) {
    const range = recentRange(days, seoulToday())
    from.value = range.from
    to.value = range.to
    preset.value = days
  }

  // 시작이 끝보다 늦으면 서버가 빈 결과를 주므로 두 값을 맞바꿔 받는다.
  function setRange(nextFrom: string, nextTo: string) {
    const [start, end] = nextFrom <= nextTo ? [nextFrom, nextTo] : [nextTo, nextFrom]
    from.value = start
    to.value = end
    preset.value = null
  }

  return { from, to, preset, query, selectPreset, setRange }
})
