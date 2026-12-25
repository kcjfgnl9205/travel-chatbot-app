import type { KakaoBubble } from '@/entities/v2-scenario'

/** 채팅방 한 차례 — 사용자가 한 말과 봇이 내보낸 말풍선들. */
export interface KakaoTurn {
  key: number
  utterance: string
  reply: KakaoBubble[]
  /** 말풍선 옆에 찍는 시각 ("오후 3:12") */
  time: string
}
