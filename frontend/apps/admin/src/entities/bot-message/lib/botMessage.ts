import type { BotMessage, BotMessageEntry, BotMessageGroup } from '../model/types'

const CARD_TITLE = '카드 제목'
const CARD_BODY = '카드 본문'
const LABEL_SEPARATOR = ' — '

/** `guide.title` → `guide`. 점이 없으면 짝을 찾지 않는다. */
function keyPrefix(key: string): string | undefined {
  const dot = key.lastIndexOf('.')
  return dot > 0 ? key.slice(0, dot) : undefined
}

/** `사용 가이드 카드 — 제목` → `사용 가이드 카드` */
function cardLabel(title: BotMessage, body: BotMessage): string {
  const [titleName] = title.label.split(LABEL_SEPARATOR)
  const [bodyName] = body.label.split(LABEL_SEPARATOR)
  return titleName && titleName === bodyName ? titleName : `${title.label} · ${body.label}`
}

/** 카드 안에서의 이름 — `사용 가이드 카드 — 본문` → `본문` */
export function partLabel(message: BotMessage): string {
  return message.label.split(LABEL_SEPARATOR)[1] ?? message.label
}

/** 제목 문구 key → 짝이 되는 본문 문구 */
function findCardPairs(items: BotMessage[]): Map<string, BotMessage> {
  const bodies = new Map<string, BotMessage>()
  for (const item of items) {
    const prefix = keyPrefix(item.key)
    if (item.format === CARD_BODY && prefix) bodies.set(prefix, item)
  }
  const pairs = new Map<string, BotMessage>()
  for (const item of items) {
    const body = bodies.get(keyPrefix(item.key) ?? '')
    if (item.format === CARD_TITLE && body) pairs.set(item.key, body)
  }
  return pairs
}

/**
 * 한 카드의 제목·본문(같은 key 앞부분 + 카드 제목/본문 자리)을 한 항목으로 묶는다.
 * 서버가 묶음 정보를 주지 않아 key·자리로 짐작한다 — 묶음 필드가 생기면 그걸로 바꾼다.
 */
export function toBotMessageEntries(items: BotMessage[]): BotMessageEntry[] {
  const pairs = findCardPairs(items)
  const pairedBodies = new Set([...pairs.values()].map((body) => body.key))
  return items
    .filter((item) => !pairedBodies.has(item.key))
    .map((item) => {
      const body = pairs.get(item.key)
      return body
        ? { id: item.key, label: cardLabel(item, body), group: item.group, messages: [item, body] }
        : { id: item.key, label: item.label, group: item.group, messages: [item] }
    })
}

/** group 이름으로 묶는다. 묶음·항목 순서는 서버가 준 순서 그대로 둔다. */
export function groupBotMessages(items: BotMessage[]): BotMessageGroup[] {
  const groups = new Map<string, BotMessageEntry[]>()
  for (const entry of toBotMessageEntries(items)) {
    groups.set(entry.group, [...(groups.get(entry.group) ?? []), entry])
  }
  return [...groups].map(([name, entries]) => ({ name, entries }))
}

/** 가장 최근에 고친 문구 — 고친 적이 없으면 undefined */
export function latestUpdated(messages: BotMessage[]): BotMessage | undefined {
  // ISO(UTC) 문자열이라 글자 순서가 곧 시간 순서다.
  return messages
    .filter((m) => m.updatedAt)
    .sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))[0]
}

/** `[["대상","대상을"],["예문"]]` → `{대상} 또는 {대상을} · {예문}` */
export function formatRequired(required: string[][]): string {
  return required.map((names) => names.map((n) => `{${n}}`).join(' 또는 ')).join(' · ')
}

/** 저장·되돌리기 응답으로 목록의 그 항목만 바꾼다(다시 불러오지 않는다). */
export function replaceBotMessage(items: BotMessage[], next: BotMessage): BotMessage[] {
  return items.map((item) => (item.key === next.key ? next : item))
}

/** 말풍선 계열은 말풍선으로, 카드·목록 계열은 카드로 미리 보여 준다. */
export function isBubbleFormat(format: string): boolean {
  return format.startsWith('말풍선')
}
