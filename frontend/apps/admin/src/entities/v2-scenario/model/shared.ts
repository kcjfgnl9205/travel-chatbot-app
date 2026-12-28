import type { KakaoBubble } from './types'

/** 되묻기·못 찾음은 글 말풍선 + 멘션 두 개다. */
export function textReply(text: string): KakaoBubble[] {
  return [{ kind: 'text', text }, { kind: 'mention' }]
}
