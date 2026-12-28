import { describe, expect, it } from 'vitest'

import { mapLinkOf } from './mapLink'

const place = { name: '센소지', regionName: '도쿄', source: 'ai', sourceId: null }

describe('mapLinkOf', () => {
  it('카카오로 확인한 곳은 카카오맵 장소 상세로 간다', () => {
    expect(mapLinkOf({ ...place, source: 'kakao', sourceId: '7913306' })).toEqual({
      label: '카카오맵',
      url: 'https://place.map.kakao.com/7913306',
    })
  })

  it('해외는 구글맵에서 이름과 지역으로 찾는다', () => {
    const { label, url } = mapLinkOf(place)
    expect(label).toBe('구글맵')
    expect(new URL(url).searchParams.get('query')).toBe('센소지 도쿄')
  })

  it('장소 번호가 번호 꼴이 아니면 구글맵으로 간다', () => {
    expect(mapLinkOf({ ...place, source: 'kakao', sourceId: '../x' }).label).toBe('구글맵')
    expect(mapLinkOf({ ...place, source: 'manual', sourceId: '123' }).label).toBe('구글맵')
  })
})
