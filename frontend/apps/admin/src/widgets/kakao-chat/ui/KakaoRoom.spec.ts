import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import KakaoRoom from './KakaoRoom.vue'

const turn = {
  key: 1,
  utterance: '강릉 호텔',
  reply: [{ kind: 'mention' as const }],
  time: '오후 3:12',
}

describe('KakaoRoom', () => {
  it('대화가 없으면 빈 자리 안내를 보여 준다', () => {
    const wrapper = mount(KakaoRoom, { props: { turns: [] }, slots: { empty: '말을 걸어 보세요' } })
    expect(wrapper.text()).toContain('말을 걸어 보세요')
  })

  it('마지막 말풍선 옆에 meta 와 시각을 붙인다', () => {
    const wrapper = mount(KakaoRoom, {
      props: { turns: [turn] },
      slots: { meta: '<b>#1</b>' },
    })
    expect(wrapper.text()).toContain('강릉 호텔')
    expect(wrapper.text()).toContain('#1')
    expect(wrapper.text()).toContain('오후 3:12')
  })

  it('답을 기다리는 동안 내 말과 입력 중 표시를 그린다', () => {
    const wrapper = mount(KakaoRoom, { props: { turns: [turn], pending: '근처 맛집' } })
    expect(wrapper.text()).toContain('근처 맛집')
    expect(wrapper.find('[role="status"]').text()).toContain('답을 만드는 중')
  })
})
