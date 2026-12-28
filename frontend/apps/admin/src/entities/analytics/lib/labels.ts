import type { MessageDomain, MessageOutcome } from '../model/types'

/** 응답 종류(outcome) — 챗봇이 그 발화에 어떻게 답했나 */
export const OUTCOME_LABELS: Record<MessageOutcome, string> = {
  search: '검색',
  fix_dates: '날짜 확인',
  route_problem: '경로 문제',
  more: '더 보기',
  ask_place: '지역 질문',
  ask_city: '도시 질문',
  // 지역만 말해서 무엇을 찾는지 되물은 경우 ("제주", "일본")
  ask_domain: '종류 질문',
  usage_guide: '사용 안내',
  not_understood: '이해 못 함',
}

export const DOMAIN_LABELS: Record<MessageDomain, string> = {
  hotel: '호텔',
  flight: '항공권',
  attraction: '관광지',
  none: '해당없음',
}

type BadgeTone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger'

/** 운영자가 먼저 봐야 할 응답(못 알아들음·경로 문제)을 색으로 끌어올린다. */
export function outcomeTone(outcome: MessageOutcome): BadgeTone {
  if (outcome === 'not_understood') return 'danger'
  if (outcome === 'route_problem') return 'warning'
  if (outcome === 'search' || outcome === 'more') return 'success'
  return 'neutral'
}

/** 라벨 사전에 없는 키(서버에 새 값이 생긴 경우)는 키 그대로 보여 준다. */
export function labelOf(labels: Record<string, string>, key: string | null | undefined): string {
  if (!key) return '—'
  return labels[key] ?? key
}
