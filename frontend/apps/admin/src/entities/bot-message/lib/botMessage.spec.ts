import { describe, expect, it } from 'vitest'

import {
  formatRequired,
  groupBotMessages,
  isBubbleFormat,
  latestUpdated,
  partLabel,
  replaceBotMessage,
  toBotMessageEntries,
} from './botMessage'

import type { BotMessage } from '../model/types'

const msg = (key: string, group: string, extra: Partial<BotMessage> = {}) =>
  ({ key, group, label: key, format: '말풍선', text: '', updatedAt: null, ...extra }) as BotMessage

const guideTitle = msg('guide.title', '사용 안내', {
  label: '사용 가이드 카드 — 제목',
  format: '카드 제목',
})
const guideBody = msg('guide.body', '사용 안내', {
  label: '사용 가이드 카드 — 본문',
  format: '카드 본문',
})

describe('toBotMessageEntries', () => {
  it('같은 key 앞부분의 카드 제목·본문을 한 항목으로 묶는다', () => {
    const entries = toBotMessageEntries([guideTitle, guideBody, msg('slow', '사용 안내')])
    expect(entries.map((e) => e.id)).toEqual(['guide.title', 'slow'])
    expect(entries[0]?.label).toBe('사용 가이드 카드')
    expect(entries[0]?.messages.map((m) => m.key)).toEqual(['guide.title', 'guide.body'])
  })

  it('본문이 제목보다 먼저 와도 제목 자리에 묶는다', () => {
    const entries = toBotMessageEntries([guideBody, guideTitle])
    expect(entries.map((e) => e.messages.length)).toEqual([2])
  })

  it('목록 카드 제목·목록 줄(도움말 카드)은 묶지 않는다', () => {
    const entries = toBotMessageEntries([
      msg('help.header', '도움말 카드', { format: '목록 카드 제목' }),
      msg('help.hotel.title', '도움말 카드', { format: '목록 줄' }),
    ])
    expect(entries).toHaveLength(2)
  })

  it('앞부분이 다른 제목·본문은 묶지 않는다', () => {
    const otherBody = msg('other.body', '사용 안내', { format: '카드 본문' })
    expect(toBotMessageEntries([guideTitle, otherBody])).toHaveLength(2)
  })
})

describe('groupBotMessages', () => {
  it('서버 순서를 지키며 group 별로 묶는다', () => {
    const groups = groupBotMessages([
      guideTitle,
      msg('help.header', '도움말 카드'),
      guideBody,
      msg('slow', '사용 안내'),
    ])
    expect(groups.map((g) => g.name)).toEqual(['사용 안내', '도움말 카드'])
    expect(groups[0]?.entries.map((e) => e.id)).toEqual(['guide.title', 'slow'])
  })

  it('빈 목록은 빈 묶음', () => {
    expect(groupBotMessages([])).toEqual([])
  })
})

describe('partLabel', () => {
  it('카드 안에서의 이름만 남긴다', () => {
    expect(partLabel(guideBody)).toBe('본문')
    expect(partLabel(msg('slow', 'g', { label: '답이 늦을 때' }))).toBe('답이 늦을 때')
  })
})

describe('latestUpdated', () => {
  it('가장 최근에 고친 문구를 고른다', () => {
    const a = msg('a', 'g', { updatedAt: '2026-12-20T03:00:00.000Z' })
    const b = msg('b', 'g', { updatedAt: '2026-12-21T03:00:00.000Z' })
    expect(latestUpdated([a, b, msg('c', 'g')])?.key).toBe('b')
  })

  it('고친 적이 없으면 undefined', () => {
    expect(latestUpdated([msg('a', 'g')])).toBeUndefined()
  })
})

describe('formatRequired', () => {
  it('안쪽은 "또는", 바깥은 "·" 로 잇는다', () => {
    expect(formatRequired([['대상', '대상을'], ['예문']])).toBe('{대상} 또는 {대상을} · {예문}')
  })

  it('필수가 없으면 빈 문자열', () => {
    expect(formatRequired([])).toBe('')
  })
})

describe('replaceBotMessage', () => {
  it('key 가 같은 항목만 바꾸고 순서는 그대로', () => {
    const list = [msg('a', 'g', { text: '1' }), msg('b', 'g', { text: '2' })]
    const next = replaceBotMessage(list, msg('b', 'g', { text: '새 문구' }))
    expect(next.map((i) => i.text)).toEqual(['1', '새 문구'])
    expect(list[1]?.text).toBe('2')
  })
})

describe('isBubbleFormat', () => {
  it.each([
    ['말풍선', true],
    ['말풍선의 한 줄', true],
    ['카드 제목', false],
    ['목록 줄', false],
  ])('%s → %s', (format, expected) => {
    expect(isBubbleFormat(format)).toBe(expected)
  })
})
