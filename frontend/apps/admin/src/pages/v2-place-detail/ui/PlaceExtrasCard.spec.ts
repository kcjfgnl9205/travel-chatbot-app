import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import type { PlaceDetail } from '@/entities/v2-place'

import PlaceExtrasCard from './PlaceExtrasCard.vue'

const detail = {
  place: { id: 101, name: '파도호텔' },
  stay: {
    stayType: 'HOTEL',
    starRating: 4,
    checkinTime: '15:00',
    checkoutTime: '11:00',
    minPrice: null,
  },
  attraction: null,
  // 월요일만 영업, 화요일은 휴무, 나머지는 줄이 없다(= 모름)
  hours: [
    { dayOfWeek: 1, open: '09:00', close: '21:00' },
    { dayOfWeek: 2, open: null, close: null },
  ],
  tags: [
    { tagId: 1, type: 'COMPANION', name: '연인', score: 0.9, source: 'MANUAL', updatedAt: '' },
  ],
  facilities: [{ facilityId: 1, name: '수영장', status: 'YES', source: 'MANUAL', updatedAt: '' }],
  links: [],
  roomCount: 2,
  embedding: null,
} as unknown as PlaceDetail

describe('PlaceExtrasCard', () => {
  it('줄이 없는 요일은 "모름", 시각이 둘 다 빈 요일은 "휴무"다', () => {
    const text = mount(PlaceExtrasCard, { props: { detail } }).text()
    expect(text).toContain('09:00~21:00')
    expect(text).toContain('휴무')
    expect(text).toContain('모름')
  })

  it('사람이 고친 태그와 AI 태그를 구분해 보여 준다', () => {
    expect(mount(PlaceExtrasCard, { props: { detail } }).text()).toContain('연인 0.9 · 사람')
  })

  it('고치기 단추는 어떤 것을 고칠지 부모에게 알린다', async () => {
    const wrapper = mount(PlaceExtrasCard, { props: { detail } })
    await wrapper
      .findAll('button')
      .find((b) => b.text() === '고치기')!
      .trigger('click')
    expect(wrapper.emitted('editHours')).toHaveLength(1)
  })
})
