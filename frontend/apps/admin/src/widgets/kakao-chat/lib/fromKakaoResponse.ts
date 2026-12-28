import type { KakaoBubble, KakaoButton, KakaoListItem } from '@/entities/v2-scenario'

type Json = Record<string, unknown>

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const text = (value: unknown) => (typeof value === 'string' ? value : '')
const list = (value: unknown) => (Array.isArray(value) ? value.filter(isObject) : [])

/** 화면에서 열어도 되는 주소만 — `javascript:` 같은 것은 버린다. */
function webUrl(value: unknown): string | undefined {
  const url = text(value)
  return /^https?:\/\//i.test(url) ? url : undefined
}

/** 카카오 버튼의 `action` 을 그림용 구분으로 줄인다. 멘션·공유 등은 모양만 같다. */
function toButton(button: Json): KakaoButton {
  const action = text(button.action)
  if (action === 'webLink') {
    const url = webUrl(button.webLinkUrl)
    return { label: text(button.label), kind: 'link', ...(url ? { url } : {}) }
  }
  if (action === 'message') {
    const said = text(button.messageText)
    return { label: text(button.label), kind: 'message', ...(said ? { messageText: said } : {}) }
  }
  return { label: text(button.label) }
}

function toListItem(item: Json): KakaoListItem {
  const url = isObject(item.link) ? webUrl(item.link.web) : undefined
  const imageUrl = webUrl(item.imageUrl)
  return {
    ...(url ? { url } : {}),
    ...(imageUrl ? { imageUrl } : {}),
    title: text(item.title),
    ...(text(item.description) ? { description: text(item.description) } : {}),
    ...(text(item.messageText) ? { messageText: text(item.messageText) } : {}),
  }
}

function toBubble(output: Json): KakaoBubble {
  if (isObject(output.simpleText)) return { kind: 'text', text: text(output.simpleText.text) }
  if (isObject(output.textCard)) {
    const card = output.textCard
    const buttons = list(card.buttons)
    // 서버는 "이어서 말하기" 를 멘션 버튼 하나 달린 textCard 로 보낸다(`mentionCard`).
    if (buttons.length === 1 && buttons[0]!.action === 'mention') return { kind: 'mention' }
    return {
      kind: 'textCard',
      ...(text(card.title) ? { title: text(card.title) } : {}),
      description: text(card.description),
      ...(buttons.length ? { buttons: buttons.map(toButton) } : {}),
    }
  }
  if (isObject(output.listCard)) {
    const card = output.listCard
    const header = isObject(card.header) ? text(card.header.title) : ''
    return { kind: 'listCard', header, items: list(card.items).map(toListItem) }
  }
  // 아직 그림이 없는 꼴(basicCard·carousel 등)은 이름이라도 보여 준다 — 조용히 빠지면 못 알아챈다.
  return {
    kind: 'text',
    text: `(화면에서 그리지 못하는 말풍선: ${Object.keys(output).join(', ')})`,
  }
}

/**
 * 카카오 스킬 응답 JSON(`{ version, template: { outputs } }`)을 말풍선 목록으로 바꾼다.
 * 서버 `v2/kakao/cards.ts` 가 내보내는 꼴(simpleText·textCard·listCard·멘션 카드)을 그린다.
 */
export function fromKakaoResponse(response: unknown): KakaoBubble[] {
  if (!isObject(response) || !isObject(response.template)) return []
  return list(response.template.outputs).map(toBubble)
}
