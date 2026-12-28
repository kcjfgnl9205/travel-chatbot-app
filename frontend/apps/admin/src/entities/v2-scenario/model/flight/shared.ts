import type { KakaoBubble, KakaoButton } from '../types'

/** 설계서·서버가 쓰는 예시 문장(`EXAMPLES.flight`). 되묻는 말 끝에 늘 붙는다. */
export const FLIGHT_EXAMPLE = '예) 인천에서 오사카 1월 12일 출발 3박'

/** 애드픽을 거치는 판매처가 하나라도 있으면 붙는다. */
export const AFFILIATE_NOTICE = '제휴링크가 포함되어 있으며, 수수료가 제공됩니다.'

/** 판매처 셋이 늘 같은 차례로 나간다 (`LINK_MERCHANTS`). */
export const MERCHANT_BUTTONS: KakaoButton[] = [
  { label: '트립닷컴에서 보기' },
  { label: '스카이스캐너에서 보기' },
  { label: '마이리얼트립에서 보기' },
]

/** 되묻기·못 찾음은 글 말풍선 + 멘션 두 개다. */
export function textReply(text: string): KakaoBubble[] {
  return [{ kind: 'text', text }, { kind: 'mention' }]
}

interface CardInput {
  title: string
  lines: string[]
  /** 판매처 주소를 못 만들면 셋이 한꺼번에 빠진다 — 셋이 같은 공항 코드를 쓴다. */
  buttons?: KakaoButton[]
}

/** 항공권 답은 textCard 한 장 + 멘션이다. */
export function cardReply({ title, lines, buttons = MERCHANT_BUTTONS }: CardInput): KakaoBubble[] {
  return [{ kind: 'textCard', title, description: lines.join('\n'), buttons }, { kind: 'mention' }]
}
