import type { AnswerTrace, ParsedQuery, TestRun } from '../model/types'

/**
 * 어디서 끝났나. 서버 `AnswerStage` 와 같다 — 설계서 17장.
 * 사전에 없는 값은 그대로 보여 준다(서버가 단계를 늘려도 화면이 비지 않게).
 */
export const STAGE_LABELS: Record<string, string> = {
  'analyze-failed': '분석 실패',
  ask: '되물음',
  'unknown-region': '모르는 지역',
  'no-places': '맞는 장소 없음',
  places: '장소 추천',
  'flight-problem': '항공권 조건 부족',
  'flight-browse': '항공권 둘러보기',
  'flight-cheapest': '항공권 최저가',
  flight: '항공권',
  'coming-soon': '준비 중',
  help: '사용 안내',
}

/** 분석한 의도. 서버 `INTENTS` 와 같다. */
export const INTENT_LABELS: Record<string, string> = {
  PLACE_RECOMMEND: '장소 추천',
  COURSE_RECOMMEND: '코스 추천',
  DESTINATION_RECOMMEND: '여행지 추천',
  FLIGHT_SEARCH: '항공권',
  GENERAL_CHAT: '그 밖의 말',
}

/** 질의 임베딩을 썼나. */
export const EMBEDDING_LABELS: Record<string, string> = {
  used: '비교함',
  disabled: '키 없음',
  failed: '호출 실패',
  skipped: '후보 없음',
}

/** 사전에 없는 값은 키 그대로 보여 준다. */
export function labelOf(labels: Record<string, string>, key: string | null | undefined): string {
  if (!key) return '—'
  return labels[key] ?? key
}

/**
 * 명세가 "아무 모양이나 되는 객체" 로 연 칸을 화면이 읽는 모양으로 좁힌다
 * (`model/types.ts` 머리말). 값이 없으면 `null` 이다.
 */
export function traceOf(run: TestRun): AnswerTrace | null {
  return (run.trace as AnswerTrace | null) ?? null
}

export function parsedQueryOf(run: TestRun): ParsedQuery | null {
  return (run.parsedQuery as ParsedQuery | null) ?? null
}

/** 그만 끝난 단계인가 — 추천이 나가지 않은 실행은 목록에서 눈에 띄게 한다. */
export function isProblemStage(stage: string | null | undefined): boolean {
  if (!stage) return false
  return ['analyze-failed', 'unknown-region', 'no-places', 'flight-problem'].includes(stage)
}
