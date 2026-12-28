/** 카카오 말풍선 한 개. 서버가 실제로 내보내는 꼴(`v2/kakao/cards.ts`)만 담는다. */
export type KakaoBubble =
  | { kind: 'text'; text: string }
  | { kind: 'textCard'; title?: string; description: string; buttons?: KakaoButton[] }
  | { kind: 'listCard'; header: string; items: KakaoListItem[] }
  /** 모든 응답 끝에 붙는 "이어서 말하기" 카드. */
  | { kind: 'mention' }

export interface KakaoButton {
  label: string
  /** `link` 판매처로 나간다 · `message` 누르면 그 말이 다시 발화로 들어온다 */
  kind?: 'link' | 'message'
  /** 판매처 주소. 있으면 눌러서 새 탭으로 연다 (발화 테스트 — 사례에는 없다). */
  url?: string
  /** `message` 단추를 누르면 사용자 말로 다시 들어가는 문장. */
  messageText?: string
}

export interface KakaoListItem {
  title: string
  description?: string
  /** 줄 오른쪽 썸네일. 없으면 그 줄만 사진 없이 나간다. */
  imageUrl?: string
  /** 누르면 사용자 발화로 다시 들어오는 문장. */
  messageText?: string
  /** 줄을 누르면 여는 주소 (`link.web`). */
  url?: string
}

/** 발화 한 줄과 그때 나가는 답. */
export interface Scenario {
  id: string
  /** 이 사례가 무엇을 보여 주는지 */
  title: string
  /** 사용자가 한 말 */
  utterance: string
  /** 왜 이렇게 답하는지. 설계서의 근거를 한 줄로. */
  why?: string
  reply: KakaoBubble[]
}

export interface ScenarioGroup {
  id: string
  label: string
  description: string
  cases: Scenario[]
}
