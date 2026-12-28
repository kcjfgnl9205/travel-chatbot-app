import { describe, expect, it } from 'vitest'

import type { PlaceTag } from '@/entities/v2-place'

import { toTagInputs, toTagScores } from './tagSelection'

const tag = (tagId: number, score: number, source: PlaceTag['source']): PlaceTag => ({
  tagId,
  type: 'mood',
  name: `태그${tagId}`,
  score,
  source,
  updatedAt: '2026-12-23T00:00:00Z',
})

describe('toTagScores', () => {
  it('붙어 있던 태그와 점수를 그대로 든다', () => {
    expect(toTagScores([tag(1, 0.9, 'LLM')])).toEqual(new Map([[1, 0.9]]))
  })
})

describe('toTagInputs', () => {
  const initial = [tag(1, 0.9, 'LLM'), tag(2, 0.5, 'MANUAL'), tag(3, 0.7, 'API')]

  it('건드리지 않은 태그는 원래 출처를 지킨다 — AI 태그가 영영 남으면 안 된다', () => {
    const sent = toTagInputs(initial, new Map([[1, 0.9]]))
    expect(sent).toEqual([{ tagId: 1, score: 0.9, source: 'LLM' }])
  })

  it('점수를 고치면 사람이 고친 것이 된다', () => {
    const sent = toTagInputs(initial, new Map([[1, 0.4]]))
    expect(sent[0]!.source).toBe('MANUAL')
  })

  it('새로 고른 태그는 사람이 고친 것이다', () => {
    const sent = toTagInputs(initial, new Map([[9, 0.8]]))
    expect(sent).toEqual([{ tagId: 9, score: 0.8, source: 'MANUAL' }])
  })

  it('뺀 태그는 보내지 않는다 — 보낸 것만 남는다', () => {
    const sent = toTagInputs(initial, new Map([[2, 0.5]]))
    expect(sent.map((t) => t.tagId)).toEqual([2])
  })
})
