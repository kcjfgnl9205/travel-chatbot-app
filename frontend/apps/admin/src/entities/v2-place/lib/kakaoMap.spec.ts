import { describe, expect, it } from 'vitest'

import { kakaoPlaceUrl } from './kakaoMap'

describe('kakaoPlaceUrl', () => {
  it('카카오로 확인한 곳은 장소 상세 주소를 준다', () => {
    expect(kakaoPlaceUrl({ source: 'kakao', sourceId: '7913306' })).toBe(
      'https://place.map.kakao.com/7913306',
    )
  })

  it('해외·직접 등록한 곳과 번호가 아닌 값은 null 이다', () => {
    expect(kakaoPlaceUrl({ source: 'ai', sourceId: null })).toBeNull()
    expect(kakaoPlaceUrl({ source: 'manual', sourceId: '123' })).toBeNull()
    expect(kakaoPlaceUrl({ source: 'kakao', sourceId: '../x' })).toBeNull()
  })
})
