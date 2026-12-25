import { describe, expect, it } from 'vitest'

import {
  INTENT_LABELS,
  STAGE_LABELS,
  isProblemStage,
  labelOf,
  parsedQueryOf,
  traceOf,
} from './trace'

import type { TestRun } from '../model/types'

const run = {
  trace: { stage: 'places' },
  parsedQuery: { intent: 'PLACE_RECOMMEND' },
} as unknown as TestRun

describe('labelOf', () => {
  it('아는 값은 한국어로 바꾼다', () => {
    expect(labelOf(STAGE_LABELS, 'no-places')).toBe('맞는 장소 없음')
    expect(labelOf(INTENT_LABELS, 'FLIGHT_SEARCH')).toBe('항공권')
    expect(labelOf(STAGE_LABELS, 'flight-cheapest')).toBe('항공권 최저가')
    expect(labelOf(STAGE_LABELS, 'flight-browse')).toBe('항공권 둘러보기')
  })

  it('서버가 늘린 값은 키 그대로 보여 준다', () => {
    expect(labelOf(STAGE_LABELS, 'brand-new')).toBe('brand-new')
  })

  it('값이 없으면 가로줄이다', () => {
    expect(labelOf(STAGE_LABELS, null)).toBe('—')
  })
})

describe('traceOf · parsedQueryOf', () => {
  it('명세가 자유 객체로 연 칸을 화면이 읽는 모양으로 준다', () => {
    expect(traceOf(run)?.stage).toBe('places')
    expect(parsedQueryOf(run)?.intent).toBe('PLACE_RECOMMEND')
  })

  it('값이 없으면 null 이다', () => {
    const empty = { trace: null, parsedQuery: null } as unknown as TestRun
    expect(traceOf(empty)).toBeNull()
    expect(parsedQueryOf(empty)).toBeNull()
  })
})

describe('isProblemStage', () => {
  it('추천이 나가지 않은 단계만 집는다', () => {
    expect(isProblemStage('no-places')).toBe(true)
    expect(isProblemStage('analyze-failed')).toBe(true)
    expect(isProblemStage('places')).toBe(false)
    expect(isProblemStage(null)).toBe(false)
  })
})
