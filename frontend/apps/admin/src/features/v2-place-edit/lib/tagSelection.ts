import type { PlaceTag } from '@/entities/v2-place'

/** 서버에 보내는 태그 한 줄. */
export interface TagInput {
  tagId: number
  score: number
  source: 'LLM' | 'MANUAL' | 'API'
}

/** 고른 태그: 태그 id → 점수. */
export type TagScores = Map<number, number>

/** 처음 상태를 고른 태그 꼴로. */
export function toTagScores(tags: PlaceTag[]): TagScores {
  return new Map(tags.map((tag) => [tag.tagId, tag.score]))
}

/**
 * 고른 태그 → 보낼 줄들.
 *
 * **건드리지 않은 태그는 원래 출처를 지킨다.** 전부 `MANUAL` 로 보내면 AI 가 붙인 태그까지
 * "사람이 고친 것" 이 되어, 태그를 다시 생성해도 영영 사라지지 않는다 (설계서 5장).
 */
export function toTagInputs(initial: PlaceTag[], chosen: TagScores): TagInput[] {
  const before = new Map(initial.map((tag) => [tag.tagId, tag]))
  return [...chosen].map(([tagId, score]) => {
    const was = before.get(tagId)
    const untouched = was && was.score === score
    return { tagId, score, source: untouched ? was.source : 'MANUAL' }
  })
}
