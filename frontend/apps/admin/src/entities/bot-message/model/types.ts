import type { components } from '@/shared/api'

type Schemas = components['schemas']

/** 봇이 보내는 고정 안내 문구 하나. 목록은 서버가 정하므로 key 를 화면에 하드코딩하지 않는다 */
export type BotMessage = Schemas['BotMessageDto']
export type BotMessagePlaceholder = Schemas['BotMessagePlaceholderDto']
export type BotMessagePreview = Schemas['BotMessagePreviewDto']
export type BotMessageList = Schemas['BotMessageListDto']

/** 화면에서 한 번에 고치는 단위 — 보통 문구 하나, 카드는 제목 + 본문 두 개 */
export interface BotMessageEntry {
  id: string
  label: string
  group: string
  messages: BotMessage[]
}

export interface BotMessageGroup {
  name: string
  entries: BotMessageEntry[]
}
