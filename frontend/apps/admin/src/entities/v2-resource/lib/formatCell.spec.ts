import { describe, expect, it } from 'vitest'

import { formatResourceCell } from './formatCell'

describe('formatResourceCell', () => {
  const row = {
    name: '강릉',
    aliases: ['강능'],
    empty: [],
    parentId: null,
    createdAt: '2026-12-23T01:00:00Z',
  }

  it('없는 값은 가로줄로 보인다', () => {
    expect(formatResourceCell({ key: 'parentId', label: '상위' }, row)).toBe('—')
    expect(formatResourceCell({ key: 'nope', label: '없음' }, row)).toBe('—')
  })

  it('빈 배열도 가로줄로 보인다 — "[]" 가 보이면 안 된다', () => {
    expect(formatResourceCell({ key: 'empty', label: '없음', format: 'list' }, row)).toBe('—')
  })

  it('배열은 쉼표로 잇는다', () => {
    expect(formatResourceCell({ key: 'aliases', label: '별칭', format: 'list' }, row)).toBe('강능')
  })

  it('나라 코드는 한글 나라 이름으로, 코드 꼴이 아니면 그대로 보인다', () => {
    const column = { key: 'countryCode', label: '나라', format: 'country' as const }
    expect(formatResourceCell(column, { countryCode: 'KR' })).toBe('대한민국')
    expect(formatResourceCell(column, { countryCode: 'jp' })).toBe('일본')
    expect(formatResourceCell(column, { countryCode: '한국' })).toBe('한국')
  })

  it('이름표가 있으면 코드 대신 그 이름을 보여 준다', () => {
    const column = { key: 'name', label: '단계', labels: { 강릉: '도시' } }
    expect(formatResourceCell(column, row)).toBe('도시')
  })

  it('이름표에 없는 값은 그대로 보여 준다 — 서버가 값을 늘려도 칸이 비지 않는다', () => {
    const column = { key: 'name', label: '단계', labels: { OTHER: '그 밖' } }
    expect(formatResourceCell(column, row)).toBe('강릉')
  })

  it('참/거짓은 예·아니오로 보여 준다 — false 가 빈 칸으로 사라지면 안 된다', () => {
    const column = { key: 'flag', label: '쓰나', format: 'bool' } as const
    expect(formatResourceCell(column, { flag: true })).toBe('예')
    expect(formatResourceCell(column, { flag: false })).toBe('아니오')
    expect(formatResourceCell(column, { flag: null })).toBe('—')
  })

  it('모양이 정해지지 않은 칸은 JSON 한 줄로 보여 준다', () => {
    const column = { key: 'codes', label: '판매처 코드', format: 'json' } as const
    expect(formatResourceCell(column, { codes: { defaultAirport: 'ICN' } })).toBe(
      '{"defaultAirport":"ICN"}',
    )
  })
})
