import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import type { PlaceDetail } from '@/entities/v2-place'

import PlaceKindCard from './PlaceKindCard.vue'

const attraction = {
  attractionType: 'HISTORY',
  admissionFee: 3000,
  needBooking: false,
  bestTime: null,
  officialUrl: 'https://ojukheon.test',
}
const render = (category: string, over: Record<string, unknown> = {}) =>
  mount(PlaceKindCard, {
    props: {
      detail: {
        place: { id: 1, category },
        stay: null,
        attraction: null,
        ...over,
      } as unknown as PlaceDetail,
    },
  })
const buttons = (wrapper: ReturnType<typeof render>) =>
  wrapper.findAll('button').map((button) => button.text())

describe('PlaceKindCard', () => {
  it('관광지 상세의 모든 칸을 보여 준다', () => {
    const wrapper = render('ATTRACTION', { attraction })
    const cells = wrapper.findAll('dd').map((dd) => dd.text())
    expect(cells).toEqual(['역사', '3,000원', '아니오', '모름', 'https://ojukheon.test'])
    expect(wrapper.find('a').attributes('href')).toBe('https://ojukheon.test')
  })

  it('입장료 0 은 무료, 비었으면 모름이다', () => {
    const fee = (admissionFee: number | null) =>
      render('BEACH', { attraction: { ...attraction, admissionFee } })
        .findAll('dd')[1]!
        .text()
    expect([fee(0), fee(null)]).toEqual(['무료', '모름'])
  })

  it('http 가 아닌 주소는 링크로 만들지 않는다', () => {
    const officialUrl = 'javascript:alert(1)'
    const wrapper = render('ATTRACTION', { attraction: { ...attraction, officialUrl } })
    expect(wrapper.find('a').exists()).toBe(false)
  })

  it('종류에 맞는 상세만 보인다', () => {
    expect(render('CAFE').text()).toBe('')
    expect(render('STAY').text()).toContain('숙소 상세')
    expect(render('STAY').text()).not.toContain('관광지 상세')
  })

  it('종류를 바꿔 남은 상세는 지울 수만 있다', async () => {
    const wrapper = render('CAFE', { attraction })
    expect(buttons(wrapper)).toEqual(['지우기'])
    await wrapper.find('button').trigger('click')
    expect(wrapper.emitted('remove')).toEqual([['attraction']])
  })
})
